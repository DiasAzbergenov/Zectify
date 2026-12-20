"""Read-only connectivity checks. No wallet, credentials, files or orders."""

import argparse
import ssl
import sys
import time
from urllib.request import Request

from specguard.overpay import LISTING, MODEL
from specguard.provider import IntelligenceError, request_json, setting

SERVER = "testnet.zec.rocks:443"
SERVICE = "/cash.z.wallet.sdk.rpc.CompactTxStreamer/"


def catalog():
    url = f"https://overpay.com/api/v1/listings/{LISTING}"
    item = request_json(Request(url, method="GET"), time.monotonic() + 15).get("data")
    if not isinstance(item, dict) or item.get("id") != LISTING:
        raise ValueError("Unexpected listing")
    low = item.get("min_authorization_cents")
    high = item.get("max_authorization_cents")
    variants = item.get("variants")
    if (
        item.get("pricing_mode") != "metered"
        or item.get("currency") != "USD"
        or item.get("delivered_content_type") != "application/json"
        or type(low) is not int
        or type(high) is not int
        or not 0 < low <= setting("SPECGUARD_OVERPAY_AUTH_CENTS", 25, 1, 25) <= high
        or not isinstance(variants, list)
        or not any(isinstance(v, dict) and v.get("key") == MODEL for v in variants)
    ):
        raise ValueError("Incompatible catalog")
    return f"Overpay public catalog OK: {MODEL}, metered USD. Account and paid inference unchecked."


def decode(name, fields, raw):
    # Only public fields used here, per zcash/lightwallet-protocol walletrpc/service.proto.
    from google.protobuf import descriptor_pb2, descriptor_pool, message_factory
    from google.protobuf.message import DecodeError

    schema = descriptor_pb2.FileDescriptorProto(name="probe.proto", syntax="proto3")
    msg = schema.message_type.add(name=name)
    for key, index, kind in fields:
        msg.field.add(name=key, number=index, type=kind, label=1)
    cls = message_factory.GetMessageClass(
        descriptor_pool.DescriptorPool().Add(schema).message_types_by_name[name]
    )
    try:
        return cls.FromString(raw)
    except DecodeError:
        raise ValueError("Invalid server response") from None


def check_chain(call):
    from google.protobuf.descriptor_pb2 import FieldDescriptorProto as F

    info = decode(
        "LightdInfo",
        [("chainName", 4, F.TYPE_STRING), ("blockHeight", 7, F.TYPE_UINT64)],
        call("GetLightdInfo"),
    )
    if info.chainName != "test" or not info.blockHeight:
        raise ValueError("Invalid testnet metadata")
    block = decode(
        "BlockID", [("height", 1, F.TYPE_UINT64), ("hash", 2, F.TYPE_BYTES)], call("GetLatestBlock")
    )
    if not block.height or abs(block.height - info.blockHeight) > 2 or len(block.hash) not in (0, 32):
        raise ValueError("Inconsistent height")
    return f"Zcash testnet RPC OK: {SERVER}, height {block.height}. No wallet or proof checked."


def testnet():
    import grpc

    roots = b"".join(
        ssl.DER_cert_to_PEM_cert(cert).encode()
        for cert in ssl.create_default_context().get_ca_certs(binary_form=True)
    )
    with grpc.secure_channel(
        SERVER,
        grpc.ssl_channel_credentials(roots or None),
        options=[("grpc.max_receive_message_length", 65536)],
    ) as channel:
        try:
            return check_chain(lambda name: channel.unary_unary(SERVICE + name)(b"", timeout=10))
        except grpc.RpcError:
            raise ValueError("Testnet unavailable") from None


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", choices=["testnet", "overpay", "both"])
    target = parser.parse_args(argv).target
    failed = False
    for label, check in [("testnet", testnet), ("overpay", catalog)]:
        if target not in ("both", label):
            continue
        try:
            print(check())
        except ImportError:
            print("Install requirements-probe.txt for the testnet probe.", file=sys.stderr)
            failed = True
        except (OSError, IntelligenceError, ValueError):
            print(
                f"{label}: unavailable or incompatible response. No order or transaction sent.",
                file=sys.stderr,
            )
            failed = True
    return 2 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
