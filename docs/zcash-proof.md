# Zectify · Zcash testnet

**Records & Verification · Zcash Build Weekend Kazakhstan**

An auditor exports a JSON report from Zectify. The reviewer gets the source files, report and receipt privately. They check the exact bytes against a commitment in an incoming shielded memo using their own wallet.

**Evidence so far.** The offline audit, local browser and CLI byte checks and simulated wallet tests passed. The [live testnet run](testnet-evidence.md) confirmed the matching Ironwood memo in a separately initialized recipient wallet. Both wallets were controlled by one operator.

## Browser workflow

Build with `npm run build` in `frontend`. From the repository root with the Python environment active, run `python -m uvicorn specguard.cloud:app --host 127.0.0.1 --port 8174 --no-proxy-headers --no-access-log`. Open http://127.0.0.1:8174/ for a new audit or http://127.0.0.1:8174/#/proof to verify existing files without uploading them.

After an audit, select **Proof → Create commitment**. Download the exact source files, audit.json and opening.json. The browser export has its own bytes. Keep it with its matching opening. Register explicitly with the sender CLI as below. To reuse a previous CLI bundle, open **Verify** and select the original files, report and matching opening or receipt instead.

The reviewer can check bytes locally without a wallet. A receipt containing a TXID stays pending until the reviewer explicitly checks the incoming memo. On the reviewer's own Linux machine only, set the verifier URL and cookie from the setup guide, then `export ZECTIFY_LOCAL_REVIEW=1` before starting the above loopback server. Use **Verify with zecd**. Only the TXID and recomputed commitment go to the local session-authenticated endpoint. It uses the same incoming memo and confirmation checks as the CLI. Keep this option disabled on shared servers. The UI exposes no spending endpoint.

## Local rehearsal

Use the repository root and Python 3.12 with `requirements.lock.txt` installed. On the existing Windows checkout, run the following in PowerShell.

```powershell
$py = ".\.venv\Scripts\python.exe"
& $py -m scripts.proof_demo
& $py -m pytest -q tests/test_proof.py tests/test_proof_rpc.py
```

The first run in a fresh folder copies the synthetic Markdown fixture, runs `specguard validate --offline`, saves the JSON export and calls `prepare` once. The finding concerns a missing retention period marked `TBD`. Offline semantic coverage stays incomplete. Subsequent runs reuse the files without overwriting anything. Use `--directory .specguard/another-demo` for a separate commitment.

Run the three checks separately to see the exit codes. Both negative controls replace exactly one byte. The report edit replaces one indentation space with a tab, preserving the parsed JSON.

```powershell
$d = ".specguard\proof-weekend"
& $py -m specguard.proof check --input "$d\spec.md" --report "$d\audit.json" --opening "$d\opening.json"
$LASTEXITCODE   # 0
& $py -m specguard.proof check --input "$d\changed-spec.md" --report "$d\audit.json" --opening "$d\opening.json"
$LASTEXITCODE   # 2
& $py -m specguard.proof check --input "$d\spec.md" --report "$d\changed-audit.json" --opening "$d\opening.json"
$LASTEXITCODE   # 2
```

For a different audit, use a fresh private directory. Repeat `--input` in report order for a multi-file bundle. These commands create a **different** commitment.

```powershell
$fresh = New-Item -ItemType Directory -Path .specguard\manual-example -ErrorAction Stop
& $py -m specguard validate --offline --input benchmarks/fixtures/proof-example.md --output "$fresh\audit.json"
& $py -m specguard.proof prepare --input benchmarks/fixtures/proof-example.md --report "$fresh\audit.json" --opening "$fresh\opening.json"
```

## Live testnet run

Set up the two wallets using [the Linux and WSL instructions](zecd/README.md). Protect `opening.json` like a receipt. To register the rehearsal commitment, retain the original files, including line endings. Never rerun the audit or `prepare` over that bundle.

### Sender

Run in the sender's Bash shell from the repository root with the Linux environment activated. The commands below assume the sender has the original rehearsal directory and both public testnet addresses from setup. Verify the reviewer address privately before sending.

```bash
d=.specguard/proof-weekend
python -m specguard.proof check --input "$d/spec.md" --report "$d/audit.json" --opening "$d/opening.json"
python -m specguard.proof wallet --role sender
```

After both checks exit 0, run the next command **once**. It sends a zero-TAZ shielded output using `FullPrivacy` and pays the wallet-calculated testnet fee. The CLI validates ownership, rejects another address of the sender wallet and reserves the receipt before calling [z_sendmany](https://zecd.org/rpc/async-operations.html).

```bash
python -m specguard.proof register --input "$d/spec.md" --report "$d/audit.json" \
  --opening "$d/opening.json" --receipt "$d/receipt.json" \
  --sender "$SENDER_UA" --recipient "$REVIEWER_UA"
```

An accepted operation returns 3. Repeat only the status command while it returns 3. On success it writes the TXID into the receipt. Record that TXID and broadcast time for the demonstration. A TXID alone establishes no confirmation.

```bash
python -m specguard.proof status --receipt "$d/receipt.json"
```

If a request times out, the operation disappears or the receipt cannot be updated, retain every file and reconcile the commitment against the sender's local history before considering any new send. The same receipt path prevents another send. A different path starts a separate registration.

### Independent reviewer

Privately transfer `spec.md`, `audit.json`, the updated `receipt.json` and, for this demo, the two altered copies. Put them in the reviewer's own `.specguard/proof-weekend` directory. Transfer bytes without text conversion. The reviewer has only their own RPC credential. The receipt already contains the nonce and commitment.

```bash
d=.specguard/proof-weekend
python -m specguard.proof wallet --role verifier
python -m specguard.proof verify --input "$d/spec.md" --report "$d/audit.json" --receipt "$d/receipt.json"
```

Repeat `verify` while it returns 3. Only exit 0 from this command establishes a match with a confirmed incoming shielded memo in the reviewer's current [wallet history](https://zecd.org/rpc/wallet-history.html). Capture the TXID, pool and confirmation count from that run. An unknown transaction or zero confirmations is pending. A mismatch, self-transfer, invalid response or expired transaction fails. The CLI checks confirmation afresh on each run.

After success, run both negative controls. Each should return 2 during the local byte check, before any RPC.

```bash
python -m specguard.proof verify --input "$d/changed-spec.md" --report "$d/audit.json" --receipt "$d/receipt.json"
echo "$?"
python -m specguard.proof verify --input "$d/spec.md" --report "$d/changed-audit.json" --receipt "$d/receipt.json"
echo "$?"
```

## Wire format v1

The commitment is SHA-256 over the concatenation of the following fields, each preceded by its byte length as an unsigned 32-bit big-endian integer.

1. ASCII `SpecGuard Proof commitment v1`
2. ASCII `testnet`
3. 32 random nonce bytes
4. ASCII audit mode from the JSON report
5. UTF-8 validator version from the JSON report
6. Number of source files as a 32-bit big-endian integer
7. One raw 32-byte SHA-256 hash per source, in audit order
8. Raw 32-byte SHA-256 hash of the exact report file

The CLI checks each source against the SHA-256 recorded in the report. The shielded memo is ASCII `specguard-proof/v1:` followed by 64 lowercase hex digits of the commitment. The recipient compares the exact memo body or its ZIP-302 zero-padded representation and requires an incoming shielded output with at least one wallet-reported confirmation. Confirmation is checked against the current wallet view on each run.

## Trust and privacy

The reviewer learns whether the supplied bytes match the commitment seen by their wallet. This provides integrity evidence for the bundle and evidence of inclusion in a block. Audit correctness, author identity, authorization and finality require separate assurances. A reviewer trusts their own wallet, its chain source and the private channel used to obtain the intended receipt. A receipt is sensitive because it opens the commitment when combined with the files. It contains no wallet keys. Treat the report, inputs and receipt as confidential data. The demo uses offline audit mode. Existing live-mode consent and transmission to DeepSeek still apply for live audits.

## Submission draft

Zectify addresses a handoff problem. A reviewer needs to know whether the specification and audit report they received are the exact files the auditor registered. One encrypted Zcash memo carries the commitment. The documents, report and random opening stay off-chain. Even a whitespace edit to the report changes the result.

**Credit.** The existing SpecGuard AI audit engine at `4d483275b95d9a771500a327fc71068b3050ea77` supplies document ingestion, evidence, analysis, JSON export and the original web interface. For Zectify we added the versioned commitment, local checks, zecd wallet integration, explicit testnet registration, receipt tracking, independent memo verification and tamper tests. Codex assisted substantially with implementation and testing.

**Live evidence.** See [the confirmed testnet transaction](testnet-evidence.md), recipient wallet observation and both tamper rejections. The same operator controlled both wallets. Keep the opening, credentials and raw wallet responses private. Record the final reviewed commit separately. The existing engine hash above identifies the baseline only. No live result should be claimed from the simulated tests.

### Three-minute demo outline

| Time | What to show |
| --- | --- |
| 0:00–0:35 | Open synthetic requirement SG-501. Show the retention-period placeholder, the real finding and incomplete offline coverage. Credit SpecGuard AI. |
| 0:35–1:10 | Show the original JSON, local check and commitment. Explain the private nonce and the only two memo fields. |
| 1:10–1:45 | Show the explicit registration, pending operation and TXID from the same bundle. Use a pre-confirmed run for timing and disclose when it was sent. |
| 1:45–2:40 | Switch to the independent wallet. Show the incoming memo match and confirmation count. Replace one byte in the Markdown, then one JSON space, and show both rejections. |
| 2:40–3:00 | Explain the integrity claim and limits. Credit the new Zcash work and Codex assistance. |

Until live verification succeeds, label the presentation a local rehearsal. Show the offline controls and clearly labeled simulated tests during the wallet segment.

The [event listing](https://luma.com/eujxqyi8) allows existing projects and describes the video and pinned-form submission. The [official event site](https://buildz.cash/#faqs) gives a cutoff of December 20 at 23:59 UTC+5 and requires a repository accessible to judges, a root README and the full commit hash. Disclose the reused audit engine and substantial Codex-assisted development. The [published jury](https://buildz.cash/) includes protocol and wallet engineers, including zecd co-developer Blake Benthall. A demo of independent memo decryption, pending and confirmed behavior, and rejection after tampering gives judges concrete behavior to assess. Confirm the exact cutoff and pinned instructions in the official Telegram topic before submission.

## Recover a receipt

When the sender already has an actual testnet TXID and the reviewer has the original opening, the reviewer can recover a separate receipt. Run in the independent reviewer environment with the verifier RPC configured. Keep TXIDs and files private. Set TXID to the existing transaction identifier in your local shell.

```bash
d=.specguard/proof-weekend
python -m specguard.proof recover --input "$d/spec.md" --report "$d/audit.json" \
  --opening "$d/opening.json" --txid "$TXID" --receipt "$d/receipt.json"
```

Choose an unused private output path. Repeat --input for additional sources in order. This command never broadcasts. It validates the local bytes, checks the incoming memo and requires confirmation before creating a new file. Exit 3 means pending. Exit 2 means the operation could not complete. Preserve the original files and check the reported issue. Re-run verify to check current confirmations after recovery.
