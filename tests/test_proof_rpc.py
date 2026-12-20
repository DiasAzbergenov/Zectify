"""Local HTTP tests of the zecd adapter. All wallet and chain data is simulated."""

import base64
import json
import tomllib
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from threading import Thread

import pytest

from scripts.proof_demo import rehearse
from specguard import proof

SENDER = "utest1" + "a" * 80
REVIEWER = "utest1" + "b" * 80
CHAIN = {"chain": "test", "initialblockdownload": False, "blocks": 123, "headers": 123}


@pytest.fixture
def simulated_rpc(tmp_path, monkeypatch):
    replies = {}
    requests = []
    methods = {}

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_POST(self):
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            name = self.path.removeprefix("/wallet/")
            expected = base64.b64encode(f"__cookie__:fixture-{name}".encode()).decode()
            if self.headers.get("Authorization") != "Basic " + expected or body["jsonrpc"] != "1.0":
                self.send_error(401)
                return
            if body["method"] not in methods[name]:
                self.send_error(404)
                return
            requests.append((name, body["method"], body["params"]))
            result = replies.get((name, body["method"]))
            if callable(result):
                result = result(*body["params"])
            error = None
            if isinstance(result, int) and result < 0:
                error = {"code": result, "message": "sensitive fixture text"}
                result = None
            self.send_response(500 if error else 200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"id": body["id"], "result": result, "error": error}).encode())

    with HTTPServer(("127.0.0.1", 0), Handler) as server:
        for role, name in [("SENDER", "sender"), ("VERIFIER", "reviewer")]:
            config = tomllib.loads(Path(f"docs/zecd/{name}.toml").read_text(encoding="utf-8"))
            assert config["network"] == "test" and config["default_wallet"] == name
            assert config["sync"]["fetch_memos"] and config["rpc"]["bind"] == "127.0.0.1"
            methods[name] = config["rpc"]["allowed_methods"]
            if name == "reviewer":
                assert set(methods[name]) == {
                    "getblockchaininfo",
                    "getwalletinfo",
                    "getnewaddress",
                    "gettransaction",
                }
            prefix = f"SPECGUARD_{role}_RPC_"
            cookie = tmp_path / (name + ".cookie")
            cookie.write_bytes(f"__cookie__:fixture-{name}\n".encode())
            monkeypatch.delenv(prefix + "USER", raising=False)
            monkeypatch.delenv(prefix + "PASSWORD", raising=False)
            monkeypatch.setenv(prefix + "COOKIE", str(cookie))
            monkeypatch.setenv(prefix + "URL", f"http://127.0.0.1:{server.server_port}/wallet/{name}")
            replies[name, "getblockchaininfo"] = CHAIN.copy()
            replies[name, "getwalletinfo"] = {"walletname": name, "private_keys_enabled": True, "balance": 0}
        thread = Thread(target=server.serve_forever, args=(0.02,), daemon=True)
        thread.start()
        try:
            yield replies, requests
        finally:
            server.shutdown()
            thread.join()


def test_simulated_preflight_and_address(simulated_rpc, capsys):
    replies, requests = simulated_rpc
    sender = ["wallet", "--role", "sender"]
    review = ["wallet", "--role", "verifier"]
    assert proof.main(sender) == 3
    replies["sender", "getwalletinfo"]["balance"] = 1.0
    assert proof.main(sender) == 0
    assert proof.main(review) == 0
    replies["reviewer", "getblockchaininfo"]["blocks"] -= 1
    assert proof.main(review) == 3
    replies["reviewer", "getblockchaininfo"] = CHAIN.copy()
    replies["reviewer", "getwalletinfo"]["fetch_memos"] = False
    assert proof.main(review) == 2
    replies["reviewer", "getwalletinfo"] = {"walletname": "sender"}
    assert proof.main(review) == 2
    assert all(method in {"getwalletinfo", "getblockchaininfo"} for _, method, _ in requests)
    capsys.readouterr()
    replies["sender", "getnewaddress"] = SENDER
    assert proof.main([*sender, "--new-address"]) == 0
    assert requests[-1] == ("sender", "getnewaddress", ["", "orchard"])
    assert capsys.readouterr().out.strip() == SENDER


def test_simulated_registration_and_independent_http_review(simulated_rpc, tmp_path, capsys):
    replies, requests = simulated_rpc
    directory = tmp_path / "rehearsal"
    rehearse(directory)
    saved = {path: path.read_bytes() for path in directory.iterdir()}
    rehearse(directory)
    assert saved == {path: path.read_bytes() for path in directory.iterdir()}
    assert not requests
    opening = directory / "opening.json"
    receipt = directory / "receipt.json"
    files = ["--input", str(directory / "spec.md"), "--report", str(directory / "audit.json")]
    opid = "opid-12345678-1234-1234-1234-123456789abc"
    txid = "b" * 64
    replies["sender", "getaddressinfo"] = lambda address: {"ismine": address == SENDER}
    replies["sender", "z_sendmany"] = opid
    send = ["--opening", str(opening), "--sender", SENDER, "--recipient", REVIEWER]
    target = ["--receipt", str(receipt)]
    assert proof.main(["register", *files, *target, *send]) == 2
    assert not receipt.exists()
    assert all(method != "z_sendmany" for _, method, _ in requests)
    replies["sender", "getwalletinfo"]["balance"] = 1
    assert proof.main(["register", *files, *target, *send]) == 3
    commitment = json.loads(saved[opening])["commitment"]
    memo = f"specguard-proof/v1:{commitment}".encode()
    output = {"address": REVIEWER, "amount": 0, "memo": memo.hex()}
    assert requests[-1] == ("sender", "z_sendmany", [SENDER, [output], None, None, "FullPrivacy"])
    replies["sender", "z_getoperationstatus"] = [{"id": opid, "status": "executing"}]
    assert proof.main(["status", *target]) == 3
    replies["sender", "z_getoperationstatus"] = [{"id": opid, "status": "success", "result": {"txid": txid}}]
    assert proof.main(["status", *target]) == 0
    assert json.loads(receipt.read_bytes())["txid"] == txid
    requests.clear()
    replies["reviewer", "gettransaction"] = -5
    assert proof.main(["verify", *files, *target]) == 3
    note = {"category": "receive", "pool": "ironwood", "memo": memo.ljust(512, b"\0").hex()}
    tx = {"txid": txid, "confirmations": 1, "details": [note]}
    replies["reviewer", "gettransaction"] = tx
    assert proof.main(["verify", *files, *target]) == 0
    assert all(name == "reviewer" for name, _, _ in requests)
    assert requests[-1] == ("reviewer", "gettransaction", [txid])
    captured = capsys.readouterr()
    assert "sensitive fixture text" not in captured.err + captured.out
    assert "__cookie__" not in captured.err + captured.out


@pytest.mark.parametrize(
    "url",
    [
        "http://127.0.0.1:18232/",
        "http://user:password@127.0.0.1:18232/wallet/sender",
        "http://127.0.0.1:18232/wallet/sender?token=fixture",
        "http://example.org:18232/wallet/sender",
        "http://[::1:18232/wallet/sender",
    ],
)
def test_invalid_route_rejected_before_reading_credentials(url, monkeypatch, capsys):
    monkeypatch.setenv("SPECGUARD_SENDER_RPC_URL", url)
    assert proof.main(["wallet", "--role", "sender"]) == 2
    assert url not in capsys.readouterr().err


def test_recover_only_after_independent_confirmation(simulated_rpc, tmp_path):
    replies, requests = simulated_rpc
    folder = tmp_path / "case"
    rehearse(folder)
    opening = folder / "opening.json"
    receipt = folder / "recovered.json"
    txid = "d" * 64
    args = ["recover", "--report", str(folder / "audit.json"), "--opening", str(opening),
            "--receipt", str(receipt), "--txid", txid, "--input", str(folder / "spec.md")]
    assert proof.main([*args[:-1], str(folder / "changed-spec.md")]) == 2
    assert not requests
    value = json.loads(opening.read_bytes())["commitment"]
    note = {"category": "receive", "pool": "orchard", "memo": "00"}
    tx = {"txid": txid, "confirmations": 0, "details": [note]}
    replies["reviewer", "gettransaction"] = tx
    assert proof.main(args) == 3
    tx["confirmations"] = 1
    assert proof.main(args) == 2
    assert not receipt.exists()
    note["memo"] = (proof.PREFIX + value.encode()).hex()
    assert proof.main(args) == 0
    before = receipt.read_bytes()
    assert proof.Receipt.model_validate_json(before).txid == txid
    assert proof.main(args) == 2
    assert receipt.read_bytes() == before
    assert all(name == "reviewer" and method in {"getblockchaininfo", "getwalletinfo", "gettransaction"}
               for name, method, _ in requests)
