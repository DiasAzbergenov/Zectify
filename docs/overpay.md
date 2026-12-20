# Optional Overpay service

The normal demonstration runs offline. A customer payment, provider credit purchase and proof registration are three separate events. The [Open for Business challenge](https://buildz.cash/challenge/overpay) requires an AI product that customers can pay for with Zcash. The event permits [testnet prototypes](https://buildz.cash/#faqs). This implementation provides a merchant-operated checkout. No paid inference, customer transfer or challenge qualification has been verified live.

## Inference

Follow the [agent guide](https://overpay.com/llms.txt), [developer guide](https://overpay.com/docs), [inference listing](https://overpay.com/docs/services/inference), [orders](https://overpay.com/docs/reference/orders) and [response objects](https://overpay.com/docs/reference/objects). The supplied campaign URL was unavailable during research. Confirm challenge-specific enrollment or credits with the organizer.

Keep secrets only in the backend process environment. Set `SPECGUARD_PROVIDER=overpay`, supply `OVERPAY_API_KEY` privately, and enable `SPECGUARD_LIVE=1` **only after approval**. Specify an approved aggregate ceiling with `SPECGUARD_OVERPAY_BUDGET_CENTS`. It defaults to zero. Each request also needs room for `SPECGUARD_OVERPAY_AUTH_CENTS`, which defaults to 25 cents. A semantic audit can make multiple paid requests. Changing quota settings does not reset previous usage. Never send a key to a browser, log, command line, file, commit or message.

- For **local configuration checks**, `python -m specguard check-provider` with Overpay selected makes no network request. It does not validate account access. `python -m specguard overpay-usage` reports aggregate order attempts, settled USD and outstanding reservations from the local ledger. The default file is `~/.specguard/usage.sqlite3`. Token and call limits are documented in [.env.example](../.env.example). Protect the ledger.
- For an **authorized operator audit**, start the single-worker API on loopback with `python -m uvicorn specguard.api:app --host 127.0.0.1 --port 8000 --no-access-log --no-proxy-headers`. Run `npm --prefix frontend run dev` in a separate uncredentialed shell. The browser shows the selected provider after upload. Live mode still needs explicit consent. The offline server intentionally refuses live startup. Keep the API private. Session creation is open to local clients, so the developer UI is unsuitable as a public payment gateway.
- Text, filenames, source metadata, findings and selected Copilot context can reach Overpay and the upstream AI provider. Do not send confidential data without authorization. The adapter submits a bearer-authenticated paid order at the fixed Overpay endpoint with `pay=merchant_credits`, a unique idempotency key and a bounded authorization. The buyer note selects `openai/gpt-5-mini`. The critic is a separate model call. Only the returned order ID is polled. Inline JSON deliveries must pass local schema, source and quotation checks. No external artifact links or tools are followed.
- There is no automatic resubmission. Unknown outcomes retain the reservation. Reconcile them privately with the merchant before any further order. A `spend_limit_reached` refusal stops the audit and reports the code. Do not retry or switch credentials to evade it. Stop if the provider changes its listing, response shape or cost semantics.

## Testnet customer checkout

Run the following **only with separate operator authorization**. The commands describe an unexecuted live path. A customer and a merchant must control different wallets. No checkout command sends coins.

1. On the merchant machine, configure a dedicated testnet wallet using [the zecd guide](zecd/README.md) and [merchant.toml](zecd/merchant.toml). Use the merchant wallet name and port 18234. Set `SPECGUARD_MERCHANT_RPC_URL=http://127.0.0.1:18234/wallet/merchant` and the private `SPECGUARD_MERCHANT_RPC_COOKIE` path. The allowlist is read-only. Obtain a verified single-receiver testnet Orchard address separately from that wallet. Check the address privately. The invoice generator checks its form only.
2. Run `python -m specguard.checkout issue --address "$MERCHANT_UA"`. Share the resulting amount, address and random invoice memo privately with the customer. The demonstration price **0.001 TAZ** is a test quantity with no monetary value. No document data appears in the memo.
3. The customer authorizes the exact amount and memo from their own testnet wallet. Exchange the TXID privately. This action is separate from the zero-value proof output.
4. Run `python -m specguard.checkout check --invoice "$INVOICE" --txid "$TXID"`. The merchant adapter checks the synced testnet chain, current confirmations and the exact address, pool, amount, incoming direction and memo on one note. See [zecd transaction history](https://zecd.org/rpc/wallet-history.html). Exit 3 means pending. Exit 2 indicates a mismatch, invalid input or an unavailable wallet. Exit 0 confirms only the payment in the current wallet view.
5. Only with the customer’s external processing consent **and** the operator’s spending approval, fulfill one invoice from the same merchant account using a fresh output path. This operation can spend real credits.

```bash
python -m specguard.checkout fulfill --invoice "$INVOICE" --txid "$TXID" \
  --input "$SOURCE" --output "$PRIVATE_REPORT" --consent --approve-spend
```

Fulfillment rechecks the payment and reserves the invoice exclusively before starting the standard CLI audit. The ledger under `~/.specguard/testnet-invoices` is private, local to one merchant host and required for replay protection. An interrupted run, bad input, provider failure or incomplete audit after reservation needs manual reconciliation. Do not retry by copying, deleting or resetting the ledger. A report with incomplete coverage is not a readiness certificate. Deliver the matched report privately. A subsequent Zcash proof requires its own explicit registration and independent review.

## Public listing check

Run `python -m scripts.network_check overpay` without a key. The command checks the [public listing endpoint](https://overpay.com/docs/reference/listings) using GET. It exits 2 if the model, currency, metering, authorization bounds or JSON delivery format do not match. A successful check leaves paid processing disabled and does not verify payment or account access.
