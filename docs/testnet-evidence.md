# Confirmed Zcash Testnet demonstration

Executed on December 20, 2026 using the submitted Zectify implementation and two freshly initialized zecd 0.11.0-rc1 testnet wallets. Both were controlled by the same operator, with separate keys, databases and RPC cookies. This demonstrates cross-wallet verification, not independent human ownership. The chain data comes from testnet.zec.rocks over TLS.

| Observation | Result |
| --- | --- |
| Faucet funding | [Valar payout of 0.125 TAZ](https://testnet.zecblock.com/tx/09accefa600784386ee327c8ccb0191440bb5b56825bc0b8c2402eb953404d39) |
| Zectify proof registration | [Transaction on testnet](https://testnet.zecblock.com/tx/f4c31e86246f266da65ff480e9ac95926fd8c3db13b472b97321d91854beb7de) |
| Privacy policy | FullPrivacy |
| Recipient value | 0 TAZ |
| Sender fee | 0.0001 TAZ |
| Received note pool | Ironwood |
| Inclusion height | 4,766,605 |
| Confirmations observed at 17:52:55 UTC (22:52:55 Kazakhstan time) | 2 |
| Recipient's decrypted memo | Exact match to the freshly generated synthetic bundle commitment |
| Original bundle | Accepted (exit 0) |
| One-byte source change | Rejected (exit 2) |
| One-byte audit JSON change | Rejected (exit 2) |

## Observed CLI output

```text
Local integrity check passed. Zcash confirmation was not checked.
Sender synced on testnet at height 4766604. Memo retrieval enabled.
Spendable balance detected. The wallet calculates the testnet fee when sending.
Pending. Run status with the same receipt.
Broadcast TXID f4c31e86246f266da65ff480e9ac95926fd8c3db13b472b97321d91854beb7de. Use the recipient wallet to verify confirmation.
Pending. The reviewer wallet has not confirmed the transaction.
Verified on Zcash testnet. Incoming ironwood memo matched. Confirmations: 2. TXID f4c31e86246f266da65ff480e9ac95926fd8c3db13b472b97321d91854beb7de.
Source bytes or source order differ from the JSON report.
CHANGED_SOURCE_EXIT=2
Report or proof metadata does not match the committed bundle.
CHANGED_REPORT_EXIT=2
```

The run used the repository's `python -m scripts.proof_demo` synthetic files, then the documented `register`, `status` and `verify` commands. The reviewer queried its own wallet-scoped RPC. The wallet reported an incoming zero-value Ironwood output and the exact memo. No private documents, wallet credentials, openings, receipts or raw wallet responses are published. The explorer can show the transaction and inclusion; it cannot independently read the shielded memo. The earlier recording shows the offline rehearsal. This record is additional live evidence, not a claim that the recording shows this transaction. No mainnet ZEC, paid inference or merchant checkout was used.

Reproduce with the [wallet guide](zecd/README.md) and [registration protocol](zcash-proof.md#live-testnet-run).
