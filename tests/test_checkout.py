"""No real funds, wallet configuration or provider calls. All responses are test doubles."""

from unittest.mock import Mock

import pytest

from specguard import checkout

ADDRESS = "utest1" + "a" * 80
TX = "d" * 64


@pytest.fixture
def sale(tmp_path, monkeypatch, capsys):
    folder = tmp_path / "test-invoices"
    monkeypatch.setattr(checkout, "INVOICES", folder)
    assert checkout.main(["issue", "--address", ADDRESS]) == 0
    invoice = next(folder.iterdir()).name
    capsys.readouterr()
    note = {
        "category": "receive",
        "amount": 0.001,
        "pool": "orchard",
        "memo": checkout.memo(invoice).encode().ljust(512, b"\0").hex(),
        "address": ADDRESS,
    }
    tx = {"txid": TX, "confirmations": 1, "details": [note]}
    wallet = Mock()
    wallet.return_value.call.return_value = tx
    monkeypatch.setattr(checkout, "Wallet", wallet)
    audit = Mock(return_value=0)
    monkeypatch.setattr(checkout.audit, "main", audit)
    return ["--invoice", invoice, "--txid", TX], tx, wallet, audit


@pytest.mark.parametrize(
    "change",
    [
        {"memo": "ab"},
        {"address": ADDRESS + "a"},
        {"amount": 0},
        {"amount": 0.00099999},
        {"amount": "0.001"},
        {"pool": "transparent"},
        {"category": "send"},
    ],
)
def test_one_matching_incoming_note_required(sale, change):
    args, tx, wallet, audit = sale
    tx["details"][0].update(change)
    assert checkout.main(["check", *args]) == 2
    wallet.assert_called_with("MERCHANT")
    wallet.return_value.call.assert_called_once_with("gettransaction", TX)
    audit.assert_not_called()


@pytest.mark.parametrize(
    "change,code",
    [
        ({"txid": "a" * 64}, 2),
        ({"confirmations": 0}, 3),
        ({"confirmations": -1}, 2),
        ({"confirmations": True}, 2),
        ({"fee": 0}, 2),
        ({"details": []}, 2),
    ],
)
def test_txid_alone_or_wallet_funded_is_insufficient(sale, change, code):
    args, tx, _, audit = sale
    tx.update(change)
    assert checkout.main(["check", *args]) == code
    audit.assert_not_called()


def test_simulated_sale_needs_two_approvals_and_cannot_be_replayed(sale, tmp_path, monkeypatch):
    args, tx, wallet, audit = sale
    assert checkout.main(["issue", "--address", "u1" + "a" * 80]) == 2
    assert checkout.main(["check", "--invoice", "../invalid", "--txid", TX]) == 2
    wallet.assert_not_called()
    assert checkout.main(["check", *args]) == 0
    audit.assert_not_called()
    monkeypatch.setenv("SPECGUARD_PROVIDER", "overpay")
    monkeypatch.setenv("SPECGUARD_LIVE", "1")
    fulfill = ["fulfill", *args, "--input", __file__, "--output", str(tmp_path / "result.json")]
    for approval in ([], ["--consent"], ["--approve-spend"]):
        assert checkout.main([*fulfill, *approval]) == 2
    audit.assert_not_called()
    fulfill.extend(["--consent", "--approve-spend"])
    tx["confirmations"] = 0
    assert checkout.main(fulfill) == 3
    tx["confirmations"] = 2
    assert checkout.main(fulfill) == 0
    assert checkout.main(fulfill) == 2
    assert sum(c.args[0][0] == "validate" for c in audit.call_args_list) == 1


def test_unknown_transaction_and_rpc_errors_are_not_payment(sale):
    args, _, wallet, audit = sale
    wallet.return_value.call.side_effect = checkout.RpcError("gettransaction", -5)
    assert checkout.main(["check", *args]) == 3
    wallet.return_value.call.side_effect = checkout.RpcError("gettransaction")
    assert checkout.main(["check", *args]) == 2
    audit.assert_not_called()
