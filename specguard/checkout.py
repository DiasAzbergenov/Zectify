"""Merchant-operated testnet checkout. No payment or proof broadcast methods."""

import argparse
import os
import re
import secrets
import sys
from pathlib import Path

from . import __main__ as audit
from .proof import ProofError, RpcError, SyncPending, Wallet, read_bounded
from .settings import live_enabled

PRICE_TAZ = 0.001
INVOICES = Path.home() / ".specguard" / "testnet-invoices"


def memo(invoice: str) -> str:
    return f"specguard-audit/v1:{invoice}"


def reserve(path: Path, value: str):
    try:
        fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError:
        raise ProofError("Already reserved. Reconcile the existing order before further action.") from None
    with os.fdopen(fd, "w", encoding="ascii") as handle:
        handle.write(value)
        handle.flush()
        os.fsync(handle.fileno())


def issue(address: str):
    # Single-receiver Orchard address, supplied privately by the merchant.
    if not re.fullmatch(r"utest1[a-z0-9]{30,500}", address):
        raise ProofError("Provide the merchant's verified Orchard-only testnet address.")
    INVOICES.mkdir(mode=0o700, parents=True, exist_ok=True)
    invoice = secrets.token_hex(16)
    reserve(INVOICES / invoice, address)
    print(f"One audit · testnet only · {PRICE_TAZ:.8f} TAZ · unpaid")
    print(f"Recipient {address}\nMemo {memo(invoice)}\nInvoice {invoice}")


def confirmations(invoice: str, txid: str) -> int:
    if not re.fullmatch("[0-9a-f]{32}", invoice) or not re.fullmatch("[0-9a-f]{64}", txid):
        raise ProofError("Invalid invoice ID or TXID.")
    address = read_bounded(INVOICES / invoice, 520).decode("ascii")
    if not re.fullmatch(r"utest1[a-z0-9]{30,500}", address):
        raise ProofError("Malformed invoice.")
    try:
        tx = Wallet("MERCHANT").call("gettransaction", txid)
    except RpcError as exc:
        if exc.code == -5:
            return 0
        raise
    if not isinstance(tx, dict) or tx.get("txid") != txid:
        raise ProofError("Wallet response did not match the transaction.")
    count = tx.get("confirmations")
    if type(count) is not int or count < 0:
        raise ProofError("Invalid or expired transaction.")
    if count == 0:
        return 0
    notes = tx.get("details")
    if (
        "fee" in tx
        or not isinstance(notes, list)
        or not all(isinstance(note, dict) and note.get("category") == "receive" for note in notes)
    ):
        raise ProofError("Expected an incoming customer payment from a separate wallet.")
    expected = memo(invoice).encode("ascii")
    for note in notes:
        if (
            note.get("pool") == "orchard"
            and note.get("address") == address
            and note.get("memo") in (expected.hex(), expected.ljust(512, b"\0").hex())
            and type(note.get("amount")) in (int, float)
            and note["amount"] == PRICE_TAZ
        ):
            return count
    raise ProofError("No matching payment. Check recipient, pool, exact amount and invoice memo.")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("issue").add_argument("--address", required=True)
    command = commands.add_parser("fulfill")
    for subcommand in (commands.add_parser("check"), command):
        subcommand.add_argument("--invoice", required=True)
        subcommand.add_argument("--txid", required=True)
    command.add_argument("--input", type=Path, action="append", required=True)
    command.add_argument("--output", type=Path, required=True)
    command.add_argument("--consent", action="store_true", help="Customer approved external processing.")
    command.add_argument("--approve-spend", action="store_true", help="Operator approves paid inference.")
    args = parser.parse_args(argv)
    try:
        if args.command == "issue":
            issue(args.address)
            return 0
        if args.command == "fulfill":
            if not (
                args.consent
                and args.approve_spend
                and live_enabled()
                and os.getenv("SPECGUARD_PROVIDER") == "overpay"
            ):
                raise ProofError("Fulfillment needs enabled Overpay, customer consent and spending approval.")
            if (
                len(args.input) > 4
                or not all(p.is_file() for p in args.input)
                or args.output.exists()
                or not args.output.parent.is_dir()
                or args.output.suffix.lower() != ".json"
            ):
                raise ProofError("Choose up to four sources and a new JSON report path.")
            if audit.main(["check-provider"]) != 0:
                return 2
        count = confirmations(args.invoice, args.txid)
        if not count:
            print("Payment pending or unknown. No audit started.")
            return 3
        print(f"Testnet payment matched · current confirmations {count}")
        if args.command == "check":
            return 0
        # One merchant host. Never retry an ambiguous inference order automatically.
        reserve(INVOICES / (args.invoice + ".claimed"), args.txid)
        files = [arg for path in args.input for arg in ("--input", str(path))]
        return audit.main(["validate", "--consent", *files, "--output", str(args.output)])
    except SyncPending:
        print("Testnet sync pending.")
        return 3
    except RpcError:
        print("Merchant wallet unavailable.", file=sys.stderr)
    except ProofError as exc:
        print(str(exc), file=sys.stderr)
    except (OSError, UnicodeError):
        print("Cannot read or reserve the local invoice.", file=sys.stderr)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
