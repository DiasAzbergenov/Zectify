import json
from pathlib import Path
from unittest.mock import Mock

import pytest

from specguard import proof
from specguard.__main__ import main as audit

SOURCE = Path("benchmarks/fixtures/placeholder.md")
TXID = "a" * 64
OPID = "opid-12345678-1234-1234-1234-123456789abc"
SENDER = "utest1" + "a" * 80
RECIPIENT = "utest1" + "b" * 80


@pytest.fixture
def bundle(tmp_path):
    report = tmp_path / "report.json"
    receipt = tmp_path / "receipt.json"
    assert audit(["validate", "--offline", "--input", str(SOURCE), "--output", str(report)]) == 0
    return report, receipt


def test_local_check_requires_every_source_in_audit_order(tmp_path):
    first = ["--input", str(SOURCE)]
    second = ["--input", str(SOURCE.with_name("correct-status.md"))]
    report = tmp_path / "audit.json"
    assert audit(["validate", "--offline", *first, *second, "--output", str(report)]) == 0
    proof_args = ["--report", str(report), "--opening", str(tmp_path / "opening.json")]
    assert proof.main(["prepare", *first, *second, *proof_args]) == 0
    assert proof.main(["check", *first, *second, *proof_args]) == 0
    assert proof.main(["check", *second, *first, *proof_args]) == 2
    assert proof.main(["check", *first, *proof_args]) == 2
    assert proof.main(["check", *first, *first, *proof_args]) == 2


def test_proof_workflow_with_simulated_wallets(bundle, monkeypatch, tmp_path):
    report, receipt_path = bundle
    calls = []
    incoming = {"txid": TXID, "confirmations": 0, "details": []}

    class SimulatedWallet:
        def __init__(self, role):
            self.role = role

        def funded_sender(self):
            return True

        def call(self, method, *params):
            calls.append((self.role, method))
            if method == "getaddressinfo":
                assert params in [(SENDER,), (RECIPIENT,)]
                return {"ismine": params == (SENDER,)}
            if method == "z_sendmany":
                assert params[-1] == "FullPrivacy"
                assert params[1][0]["amount"] == 0
                reserved = proof.Receipt.model_validate_json(receipt_path.read_bytes())
                assert bytes.fromhex(params[1][0]["memo"]) == reserved.memo()
                incoming["details"] = [
                    {
                        "category": "receive",
                        "pool": "orchard",
                        "memo": reserved.memo().ljust(512, b"\0").hex(),
                    }
                ]
                return OPID
            if method == "z_getoperationstatus":
                assert params == ([OPID],)
                return [{"id": OPID, "status": "success", "result": {"txid": TXID}}]
            assert method == "gettransaction"
            assert params == (TXID,)
            return incoming

    monkeypatch.setattr(proof, "Wallet", SimulatedWallet)
    receipt_args = ["--receipt", str(receipt_path)]
    files = ["--input", str(SOURCE), "--report", str(report)]
    opening_path = tmp_path / "opening.json"
    opening_args = ["--opening", str(opening_path)]
    send = ["--sender", SENDER, "--recipient", RECIPIENT]
    assert proof.main(["prepare", *files, *opening_args]) == 0
    saved_opening = opening_path.read_bytes()
    assert proof.main(["prepare", *files, *opening_args]) == 2
    assert opening_path.read_bytes() == saved_opening
    assert proof.main(["check", *files, *opening_args]) == 0
    assert calls == []
    assert proof.main(["register", *receipt_args, *files, *send, *opening_args]) == 3
    opening = proof.Opening.model_validate_json(saved_opening)
    receipt = proof.Receipt.model_validate_json(receipt_path.read_bytes())
    assert opening.commitment == receipt.commitment
    assert proof.main(["register", *receipt_args, *files, *send]) == 2
    assert proof.main(["status", *receipt_args]) == 0
    assert proof.main(["verify", *receipt_args, *files]) == 3
    incoming["confirmations"] = 1
    assert proof.main(["verify", *receipt_args, *files]) == 0
    changed = tmp_path / "changed.md"
    original = SOURCE.read_bytes()
    assert b"501" in original
    changed.write_bytes(original.replace(b"501", b"502", 1))
    assert proof.main(["check", *opening_args, "--input", str(changed), "--report", str(report)]) == 2
    assert proof.main(["verify", *receipt_args, "--input", str(changed), "--report", str(report)]) == 2
    original_json = report.read_bytes()
    altered_json = original_json.replace(b"  ", b" \t", 1)
    assert altered_json != original_json and json.loads(altered_json) == json.loads(original_json)
    changed_report = tmp_path / "changed.json"
    changed_report.write_bytes(altered_json)
    changed_files = ["--input", str(SOURCE), "--report", str(changed_report)]
    assert proof.main(["check", *changed_files, *opening_args]) == 2
    assert proof.main(["verify", *receipt_args, *changed_files]) == 2
    incoming["details"][0]["category"] = "send"
    assert proof.main(["verify", *receipt_args, *files]) == 2
    incoming["details"][0]["category"] = "receive"
    incoming["details"][0]["memo"] = "61"
    assert proof.main(["verify", *receipt_args, *files]) == 2
    assert calls == [
        ("SENDER", "getaddressinfo"),
        ("SENDER", "getaddressinfo"),
        ("SENDER", "z_sendmany"),
        ("SENDER", "z_getoperationstatus"),
        ("VERIFIER", "gettransaction"),
        ("VERIFIER", "gettransaction"),
        ("VERIFIER", "gettransaction"),
        ("VERIFIER", "gettransaction"),
    ]


def test_simulated_sender_refuses_own_second_address_before_reservation(bundle, monkeypatch):
    report, receipt = bundle
    wallet = Mock()
    monkeypatch.setattr(proof, "Wallet", wallet)
    wallet.return_value.funded_sender.return_value = True
    rpc = wallet.return_value.call
    rpc.return_value = {"ismine": True}
    files = ["--input", str(SOURCE), "--report", str(report), "--receipt", str(receipt)]
    assert proof.main(["register", *files, "--sender", SENDER, "--recipient", RECIPIENT]) == 2
    wallet.assert_called_once_with("SENDER")
    assert [call.args for call in rpc.call_args_list] == [
        ("getaddressinfo", SENDER),
        ("getaddressinfo", RECIPIENT),
    ]
    assert not receipt.exists()


@pytest.fixture
def simulated_review(bundle, monkeypatch):
    report, path = bundle
    nonce = bytes(32)
    receipt = proof.Receipt(
        nonce=nonce.hex(), commitment=proof.bundle_commitment([SOURCE], report, nonce), txid=TXID
    )
    path.write_text(receipt.model_dump_json(), encoding="utf-8")
    args = ["verify", "--input", str(SOURCE), "--report", str(report), "--receipt", str(path)]
    note = {"category": "receive", "pool": "ironwood", "memo": receipt.memo().hex()}
    tx = {"txid": TXID, "confirmations": 1, "details": [note]}
    wallet = Mock()
    monkeypatch.setattr(proof, "Wallet", wallet)
    wallet.return_value.call.return_value = tx
    return args, tx, wallet.return_value.call


def test_simulated_review_rechecks_confirmation_after_reorg(simulated_review):
    args, tx, rpc = simulated_review
    rpc.side_effect = [proof.RpcError("gettransaction", -5), tx, {**tx, "confirmations": 0}]
    assert proof.main(args) == 3
    assert proof.main(args) == 0
    assert proof.main(args) == 3


@pytest.mark.parametrize(
    "invalid",
    [
        {"txid": "b" * 64},
        {"confirmations": -1},
        {"confirmations": True},
        {"confirmations": "1"},
        {"fee": -0.0001},
        {"details": [{"category": "receive", "pool": "sapling"}]},
        {"details": [{"category": "receive", "pool": "orchard", "memo": []}]},
    ],
)
def test_simulated_review_rejects_invalid_transaction(simulated_review, invalid):
    args, tx, _ = simulated_review
    tx.update(invalid)
    assert proof.main(args) == 2


def test_simulated_review_rejects_transparent_memo(simulated_review):
    args, tx, _ = simulated_review
    tx["details"][0]["pool"] = "transparent"
    assert proof.main(args) == 2


def test_simulated_review_rejects_self_transfer(simulated_review):
    args, tx, _ = simulated_review
    tx["details"].append({**tx["details"][0], "category": "send"})
    assert proof.main(args) == 2


@pytest.mark.parametrize(
    "response",
    [
        {"chain": "main", "initialblockdownload": False},
        {"chain": "test", "initialblockdownload": True},
    ],
)
def test_wallet_requires_synced_testnet(monkeypatch, response):
    monkeypatch.delenv("SPECGUARD_SENDER_RPC_COOKIE", raising=False)
    monkeypatch.setenv("SPECGUARD_SENDER_RPC_URL", "http://127.0.0.1:18232/wallet/sender")
    monkeypatch.setenv("SPECGUARD_SENDER_RPC_USER", "test")
    monkeypatch.setenv("SPECGUARD_SENDER_RPC_PASSWORD", "test")
    monkeypatch.setattr(proof.Wallet, "call", lambda self, method: response)
    with pytest.raises(proof.ProofError):
        proof.Wallet("SENDER")
