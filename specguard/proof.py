"""Register and independently verify SpecGuard audit bundles on Zcash testnet."""

from __future__ import annotations

import argparse
import base64
import hashlib
import hmac
import json
import math
import os
import re
import secrets
import sys
from http.client import HTTPException
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from .__main__ import _write
from .ingest import MAX_UPLOAD_BYTES
from .models import AuditResult

DOMAIN = b"SpecGuard Proof commitment v1"
PREFIX = b"specguard-proof/v1:"
SHIELDED_POOLS = {"sapling", "orchard", "ironwood"}


class ProofError(ValueError):
    pass


class SyncPending(ProofError):
    pass


class Opening(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    version: int = Field(default=1, ge=1, le=1)
    network: str = Field(default="testnet", pattern=r"^testnet$")
    nonce: str = Field(pattern=r"^[a-f0-9]{64}$")
    commitment: str = Field(pattern=r"^[a-f0-9]{64}$")


class Receipt(Opening):
    operation: str | None = Field(default=None, pattern=r"^opid-[a-f0-9-]{36}$")
    txid: str | None = Field(default=None, pattern=r"^[a-f0-9]{64}$")

    def memo(self) -> bytes:
        return PREFIX + self.commitment.encode("ascii")


def read_bounded(path: Path, limit: int) -> bytes:
    with path.open("rb") as file:
        data = file.read(limit + 1)
    if len(data) > limit:
        raise ProofError("Input exceeds the supported size.")
    return data


def bundle_commitment(inputs: list[Path], report: Path, nonce: bytes) -> str:
    report_bytes = read_bounded(report, 64 * 1024 * 1024)
    audit = AuditResult.model_validate_json(report_bytes)
    if len(inputs) != len(audit.documents):
        raise ProofError("Provide every audited source in report order.")
    digests = [hashlib.sha256(read_bounded(path, MAX_UPLOAD_BYTES)).digest() for path in inputs]
    if [digest.hex() for digest in digests] != [doc.sha256 for doc in audit.documents]:
        raise ProofError("Source bytes or source order differ from the JSON report.")
    # Each field is framed independently, including each source and the count.
    fields = [
        DOMAIN,
        b"testnet",
        nonce,
        audit.mode.encode("ascii"),
        audit.agent_version.encode("utf-8"),
        len(digests).to_bytes(4, "big"),
        *digests,
        hashlib.sha256(report_bytes).digest(),
    ]
    return hashlib.sha256(b"".join(len(field).to_bytes(4, "big") + field for field in fields)).hexdigest()


class RpcError(ProofError):
    def __init__(self, method: str, code: int | None = None):
        super().__init__(f"Wallet RPC unavailable or rejected {method} (code {code}).")
        self.code = code


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def rpc_credentials(prefix: str) -> bytes:
    cookie = os.environ.get(prefix + "COOKIE")
    username = os.environ.get(prefix + "USER")
    password = os.environ.get(prefix + "PASSWORD")
    if cookie:
        if username or password:
            raise ProofError(f"Configure only one authentication method for {prefix}URL.")
        try:
            credentials = read_bounded(Path(cookie), 4096).rstrip(b"\r\n")
        except OSError:
            raise ProofError(f"Cannot read {prefix}COOKIE. Check that zecd is running.") from None
        if not re.fullmatch(rb"__cookie__:[!-~]+", credentials):
            raise ProofError(f"Invalid zecd cookie in {prefix}COOKIE.")
        return credentials
    if not username or not password:
        raise ProofError(f"Configure {prefix}COOKIE or {prefix}USER and {prefix}PASSWORD locally.")
    return f"{username}:{password}".encode()


class Wallet:
    def __init__(self, role: str):
        prefix = f"SPECGUARD_{role}_RPC_"
        self.url = os.environ.get(prefix + "URL", "")
        match = re.fullmatch(
            r"http://(?:127\.0\.0\.1|\[::1\]):([0-9]{1,5})/wallet/([a-zA-Z0-9_-]+)", self.url
        )
        if not match or not 1 <= int(match[1]) <= 65535:
            raise ProofError(f"Configure {prefix}URL with a loopback zecd /wallet/<name> endpoint.")
        credentials = base64.b64encode(rpc_credentials(prefix)).decode("ascii")
        self.headers = {"Authorization": f"Basic {credentials}", "Content-Type": "application/json"}
        self.opener = build_opener(ProxyHandler({}), NoRedirect())
        chain = self.call("getblockchaininfo")
        if not isinstance(chain, dict) or chain.get("chain") != "test":
            raise ProofError("The wallet must report Zcash testnet.")
        if chain.get("initialblockdownload") is True:
            raise SyncPending("The testnet wallet is still syncing.")
        self.height = chain.get("blocks")
        tip = chain.get("headers")
        if (
            chain.get("initialblockdownload") is not False
            or type(self.height) is not int
            or type(tip) is not int
        ):
            raise ProofError("Invalid wallet sync status.")
        if self.height <= 0 or self.height != tip:
            raise SyncPending("The testnet wallet has not scanned to the chain tip.")
        info = self.call("getwalletinfo")
        if not isinstance(info, dict) or info.get("walletname") != match[2]:
            raise ProofError("The wallet name does not match the configured route.")
        if info.get("fetch_memos", True) is not True:
            raise ProofError("Enable fetch_memos in zecd and wait for the wallet to sync.")
        self.info = info

    def funded_sender(self) -> bool:
        if self.info.get("private_keys_enabled") is not True or self.info.get("unlocked_until") == 0:
            raise ProofError("The sender is locked or watch-only.")
        balance = self.info.get("balance")
        if (
            type(balance) not in (int, float)
            or balance < 0
            or (isinstance(balance, float) and not math.isfinite(balance))
        ):
            raise ProofError("Invalid wallet balance.")
        return balance > 0

    def call(self, method: str, *params):
        request = Request(
            self.url,
            json.dumps(
                {"jsonrpc": "1.0", "id": "specguard-proof", "method": method, "params": params}
            ).encode(),
            self.headers,
        )
        try:
            try:
                response = self.opener.open(request, timeout=20)
            except HTTPError as error:
                response = error
            with response:
                limit = 2 * 1024 * 1024
                body = response.read(limit + 1)
                if len(body) > limit:
                    raise RpcError(method)
                data = json.loads(body)
        except (OSError, ValueError, HTTPException, RecursionError):
            raise RpcError(method) from None
        if not isinstance(data, dict) or data.get("id") != "specguard-proof":
            raise RpcError(method)
        if isinstance(error := data.get("error"), dict):
            code = error.get("code")
            raise RpcError(method, code if type(code) is int else None)
        if response.status != 200 or "result" not in data or data.get("error") is not None:
            raise RpcError(method)
        return data["result"]


def wallet_check(role: str, new_address: bool) -> int:
    wallet = Wallet(role.upper())
    if new_address:
        address = wallet.call("getnewaddress", "", "orchard")
        if not isinstance(address, str) or not re.fullmatch(r"utest1[a-z0-9]{30,500}", address):
            raise ProofError("The wallet did not return a testnet unified address.")
        print(address)
        return 0
    print(f"{role.capitalize()} synced on testnet at height {wallet.height}. Memo retrieval enabled.")
    if role == "sender":
        if not wallet.funded_sender():
            print("No spendable balance yet. Check funding and wait for wallet confirmations.")
            return 3
        print("Spendable balance detected. The wallet calculates the testnet fee when sending.")
    return 0


def create_opening(args: argparse.Namespace) -> Opening:
    nonce = secrets.token_bytes(32)
    return Opening(nonce=nonce.hex(), commitment=bundle_commitment(args.input, args.report, nonce))


def check_opening(args: argparse.Namespace, opening: Opening) -> None:
    expected = bundle_commitment(args.input, args.report, bytes.fromhex(opening.nonce))
    if not hmac.compare_digest(expected, opening.commitment):
        raise ProofError("Report or proof metadata does not match the committed bundle.")


def write_new(path: Path, opening: Opening, exists_message: str) -> None:
    try:
        fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError:
        raise ProofError(exists_message) from None
    with os.fdopen(fd, "w", encoding="utf-8") as file:
        file.write(opening.model_dump_json(indent=2) + "\n")
        file.flush()
        os.fsync(file.fileno())


def register(args: argparse.Namespace) -> int:
    exists_message = "Receipt already exists. Use status to resume without sending again."
    if args.receipt.exists():
        raise ProofError(exists_message)
    if args.opening is None:
        opening = create_opening(args)
    else:
        opening = Opening.model_validate_json(read_bounded(args.opening, 4096))
        check_opening(args, opening)
    receipt = Receipt(**opening.model_dump())
    for address in (args.sender, args.recipient):
        if not re.fullmatch(r"(utest1|ztestsapling1)[a-z0-9]{30,500}", address):
            raise ProofError("Use a shielded testnet address.")
    if args.sender == args.recipient:
        raise ProofError("Use a separate recipient wallet.")
    wallet = Wallet("SENDER")
    if not wallet.funded_sender():
        raise ProofError("No spendable balance yet. Registration has not started.")
    sender = wallet.call("getaddressinfo", args.sender)
    if not isinstance(sender, dict) or sender.get("ismine") is not True:
        raise ProofError("The sender address must belong to the sender wallet.")
    recipient = wallet.call("getaddressinfo", args.recipient)
    if not isinstance(recipient, dict) or recipient.get("ismine") is not False:
        raise ProofError("Use a recipient address outside the sender wallet.")
    # Reserve the destination before sending. A lost response must never trigger a second send.
    write_new(args.receipt, receipt, exists_message)
    opid = wallet.call(
        "z_sendmany",
        args.sender,
        [{"address": args.recipient, "amount": 0, "memo": receipt.memo().hex()}],
        None,
        None,
        "FullPrivacy",
    )
    receipt = Receipt.model_validate({**receipt.model_dump(), "operation": opid})
    if receipt.operation is None:
        raise ProofError("No operation ID was returned. Reconcile the sender wallet before retrying.")
    _write(args.receipt, receipt.model_dump_json(indent=2) + "\n")
    print("Pending. Run status with the same receipt.")
    return 3


def status(path: Path, receipt: Receipt) -> int:
    if receipt.txid is not None:
        print(f"Saved TXID {receipt.txid}. Use the recipient wallet to verify confirmation.")
        return 0
    if receipt.operation is None:
        raise ProofError("Submission outcome unknown. Reconcile wallet history before retrying.")
    operations = Wallet("SENDER").call("z_getoperationstatus", [receipt.operation])
    if (
        not isinstance(operations, list)
        or len(operations) != 1
        or not isinstance(operations[0], dict)
        or operations[0].get("id") != receipt.operation
    ):
        raise ProofError("Operation unavailable. Reconcile wallet history before retrying.")
    operation = operations[0]
    if operation.get("status") in ("queued", "executing"):
        print("Pending wallet operation.")
        return 3
    if operation.get("status") != "success":
        raise ProofError("Wallet operation failed or returned an unknown state.")
    result = operation.get("result")
    if not isinstance(result, dict):
        raise ProofError("Wallet did not return a transaction result.")
    receipt = Receipt.model_validate({**receipt.model_dump(), "txid": result.get("txid")})
    if receipt.txid is None:
        raise ProofError("Wallet did not return a TXID.")
    _write(path, receipt.model_dump_json(indent=2) + "\n")
    print(f"Broadcast TXID {receipt.txid}. Use the recipient wallet to verify confirmation.")
    return 0


def verify(args: argparse.Namespace, receipt: Receipt) -> int:
    check_opening(args, receipt)
    if receipt.txid is None:
        if receipt.operation is None:
            raise ProofError("No operation or TXID recorded. Check the sender wallet before any retry.")
        print("Pending. No TXID is available.")
        return 3
    confirmations, pool = confirm_memo(receipt.txid, receipt.commitment)
    if not confirmations:
        print("Pending. The reviewer wallet has not confirmed the transaction.")
        return 3
    print(
        f"Verified on Zcash testnet. Incoming {pool} memo matched. Confirmations: {confirmations}. TXID {receipt.txid}."
    )
    return 0


def confirm_memo(txid: str, commitment: str) -> tuple[int, str | None]:
    try:
        tx = Wallet("VERIFIER").call("gettransaction", txid)
    except RpcError as error:
        if error.code != -5:
            raise
        return 0, None
    if not isinstance(tx, dict) or tx.get("txid") != txid:
        raise ProofError("The wallet returned a different transaction.")
    confirmations = tx.get("confirmations")
    if type(confirmations) is not int or confirmations < 0:
        raise ProofError("Transaction expired or the wallet returned invalid confirmations.")
    if confirmations == 0:
        return 0, None
    expected = PREFIX + commitment.encode("ascii")
    expected_memos = {expected.hex(), expected.ljust(512, b"\0").hex()}
    details = tx.get("details")
    if not isinstance(details, list):
        raise ProofError("Missing recipient wallet transaction details.")
    # zecd reports both send and receive for a transfer to another address of the same wallet.
    if "fee" in tx or any(isinstance(note, dict) and note.get("category") == "send" for note in details):
        raise ProofError("The reviewing wallet funded this transaction. Use an independent wallet.")
    for note in details:
        if not isinstance(note, dict) or note.get("category") != "receive":
            continue
        pool, memo = note.get("pool"), note.get("memo")
        if (
            isinstance(pool, str)
            and pool in SHIELDED_POOLS
            and isinstance(memo, str)
            and memo in expected_memos
        ):
            return confirmations, pool
    raise ProofError("The recipient wallet has no matching shielded memo in this transaction.")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    wallet = commands.add_parser("wallet", help="Check one zecd wallet without sending a transaction.")
    wallet.add_argument("--role", choices=("sender", "verifier"), required=True)
    wallet.add_argument("--new-address", action="store_true", help="Issue and print an Orchard testnet UA.")
    for name in ("prepare", "check", "register", "status", "verify", "recover"):
        command = commands.add_parser(name)
        if name in {"prepare", "check", "register", "recover"}:
            command.add_argument("--opening", required=name != "register", type=Path)
        if name in {"register", "status", "verify", "recover"}:
            command.add_argument("--receipt", required=True, type=Path)
        if name != "status":
            command.add_argument("--input", required=True, action="append", type=Path)
            command.add_argument("--report", required=True, type=Path)
        if name == "recover":
            command.add_argument("--txid", required=True, help="Existing testnet TXID from the sender.")
        if name == "register":
            command.add_argument("--sender", required=True)
            command.add_argument("--recipient", required=True)
    args = parser.parse_args(argv)
    try:
        if args.command == "wallet":
            return wallet_check(args.role, args.new_address)
        if args.command == "prepare":
            write_new(args.opening, create_opening(args), "Opening already exists.")
            print("Local commitment saved. Zcash registration has not started.")
            return 0
        if args.command == "check":
            opening = Opening.model_validate_json(read_bounded(args.opening, 4096))
            check_opening(args, opening)
            print("Local integrity check passed. Zcash confirmation was not checked.")
            return 0
        if args.command == "register":
            return register(args)
        if args.command == "recover":
            # No sender RPC or re-broadcast after a lost operation or external send.
            if args.receipt.exists():
                raise ProofError("Choose a new receipt path. Existing receipts are never replaced.")
            opening = Opening.model_validate_json(read_bounded(args.opening, 4096))
            receipt = Receipt(**opening.model_dump(), txid=args.txid)
            result = verify(args, receipt)
            if result == 0:
                write_new(args.receipt, receipt, "Receipt already exists.")
                print("Recovered a private receipt. Recheck it with verify for current confirmations.")
            return result
        receipt = Receipt.model_validate_json(read_bounded(args.receipt, 4096))
        if args.command == "status":
            return status(args.receipt, receipt)
        return verify(args, receipt)
    except ValidationError:
        print("Invalid audit report, proof metadata, or wallet identifier.", file=sys.stderr)
    except SyncPending as error:
        print(error, file=sys.stderr)
        if args.command != "register":
            return 3
        print("Registration has not started.", file=sys.stderr)
    except ProofError as error:
        print(error, file=sys.stderr)
    except OSError:
        print("Could not read or write proof files.", file=sys.stderr)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
