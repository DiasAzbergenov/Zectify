import pytest

from scripts import network_check as probe


def test_catalog_read_only(monkeypatch):
    item = dict(
        id=probe.LISTING,
        variants=[{"key": probe.MODEL}],
        pricing_mode="metered",
        currency="USD",
        delivered_content_type="application/json",
        min_authorization_cents=1,
        max_authorization_cents=500,
    )

    def respond(request, deadline):
        assert request.get_method() == "GET" and not request.data
        assert not request.has_header("Authorization")
        assert request.full_url == f"https://overpay.com/api/v1/listings/{probe.LISTING}"
        return {"data": item}

    monkeypatch.setattr(probe, "request_json", respond)
    monkeypatch.setenv("SPECGUARD_OVERPAY_AUTH_CENTS", "25")
    assert probe.main(["overpay"]) == 0
    item["max_authorization_cents"] = 24
    assert probe.main(["overpay"]) == 2
    item["max_authorization_cents"] = 500
    item["variants"] = []
    assert probe.main(["overpay"]) == 2


def test_testnet_only():
    pytest.importorskip("google.protobuf.message_factory")
    replies = {"GetLightdInfo": b"\x22\x04test\x38\x64", "GetLatestBlock": b"\x08\x64"}
    assert "height 100" in probe.check_chain(replies.__getitem__)
    replies["GetLatestBlock"] = b"\x08\x01"
    with pytest.raises(ValueError):
        probe.check_chain(replies.__getitem__)
    replies["GetLatestBlock"] = b"\x08\x64"
    replies["GetLightdInfo"] = b"\x22\x04main\x38\x64"
    with pytest.raises(ValueError):
        probe.check_chain(replies.__getitem__)
