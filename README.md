# Zectify

**SAMRUK · Records & Verification · Zcash Build Weekend Kazakhstan**

Zectify is a privacy-preserving document integrity and requirements-audit platform for organizations, auditors, contractors and independent reviewers. It binds the ordered source files and exact audit export to a randomized cryptographic commitment. A reviewer can check the files privately and compare the commitment with a shielded memo in their own Zcash testnet wallet.

### Try the proof in 60 seconds after setup

1. [Install and start Zectify](#4-installation), then choose **Run demo audit**. Find the conflicting 80,000 and 50,000 KZT limits in the [sample contract requirements](benchmarks/fixtures/bank-audit.md).
2. Choose **Create commitment**, then confirm in **Proof**. The original files should show **Verified locally**.
3. Choose **Change one byte**. Both altered copies should fail verification, even though each file keeps its original size.

Prefer a terminal? After installing the Python dependencies, run `python -m scripts.proof_demo` from the repository root. Exit code 0 means the original passed and both altered copies failed. The rehearsal runs offline without keys or funds.

| What we checked | Result |
| --- | --- |
| [Local proof and production UI](PROJECT_STATUS.md) | 199 Python tests passed, 3 Windows-only tests skipped. All 67 frontend unit tests and 21 production browser checks passed. |
| [Public network probes](#9-reproduce-the-public-network-checks) | A Zcash testnet server reported height 4,766,442 during testing. The Overpay catalog listed the requested model. |
| [Live shielded memo verification](docs/testnet-evidence.md) | Confirmed on Zcash testnet at height 4,766,605; a separate recipient wallet decrypted the matching Ironwood memo (2 confirmations observed). Both tamper cases rejected. [View transaction](https://testnet.zecblock.com/tx/f4c31e86246f266da65ff480e9ac95926fd8c3db13b472b97321d91854beb7de). |

[Judge script](docs/demo.md) · [Architecture](docs/architecture.md) · [Zcash protocol](docs/zcash-proof.md) · [Optional Overpay service](docs/overpay.md) · [Validation record](docs/validation.md)

![Zectify workspace](docs/screenshots/workspace.png)

## 1. Team

| Member | Role |
| --- | --- |
| Azbergenov Dias | Project developer |
| Ramazanov Dias | Project developer |

## 2. Project Description

Organizations exchange technical specifications, agreements and review reports with external partners. A valid-looking document can silently change after approval. Zectify detects contradictions during requirements review and lets a recipient verify the exact reviewed files against a commitment. The synthetic demo uses conflicting financial thresholds of 80,000 and 50,000 KZT to illustrate this workflow. It detects a single-byte change to either the specification or its audit report, including edits that leave parsed JSON unchanged.

**Prior work.** [SpecGuard AI](https://github.com/DiasRamazanov/specguard-ai) at `4d483275b95d9a771500a327fc71068b3050ea77` supplied the parser, evidence-based audit engine, offline checks, original reporting, web workspace and earlier mascot. The current [Dias guide](docs/dias.md) defines the shared 3D character. The project uses the existing dependency licenses. The reference assets are not required to run the demo.

**Proof work.** The project adds the v1 commitment protocol, opening and receipt files, testnet-only zecd adapter, explicit registration, independent memo checks, browser export and review, one-byte controls and regression tests. OpenAI Codex assisted substantially with design, code, tests, documentation and demo preparation. The testnet work is a separate extension of the original engine.

## 3. Zcash Integration

The sender uses zecd's asynchronous `z_sendmany` with `FullPrivacy` for a zero-TAZ shielded output plus a testnet fee. Its 83-byte memo consists of `specguard-proof/v1:` and 64 lowercase hex characters. The reviewer's own zecd instance decrypts the incoming note. Verification checks the TXID, shielded pool, exact memo, receive direction and at least one current confirmation. A sender-funded transaction cannot serve as independent review.

The browser review hashes selected files locally. The optional reviewer endpoint receives only the TXID and commitment. Audit uploads go to the configured Zectify backend. The offline demo uses a local backend and no external inference. Keep documents, opening and receipt private. Anyone with the opening and candidate files can test a match. The sender and recipient can read the memo, as can holders of appropriate viewing keys. A light server can observe requests. The proof establishes integrity relative to a trusted receipt and wallet view. It cannot certify authorship, audit accuracy or permanent finality.

## 4. Installation

Use Python 3.12, Node.js 22.23 or 24 and npm. To get the source in Bash, run the following commands. For a submission review, check out the commit selected in the entry form before installing dependencies.

```bash
git clone https://github.com/DiasAzbergenov/Zectify.git
cd Zectify
```

Install from the repository root.

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.lock.txt
npm --prefix frontend ci --no-audit --no-fund
npm --prefix frontend run build
```

On Windows use `py -3.12 -m venv .venv` and `.\.venv\Scripts\Activate.ps1` for the first two commands. PDF, Markdown and UTF-8 TXT are supported. Use a trusted local folder outside cloud sync for private documents. No wallet, API key or payment is needed for local testing.

## 5. Running the Project

For Windows, double-click **Start-Local-Review.cmd** after installation and open [the local workspace](http://127.0.0.1:8177/) or [the standalone review view](http://127.0.0.1:8177/#/proof). The launcher disables provider and wallet access. Press Ctrl+C to stop the server.

For other systems or manual startup, keep both Zectify switches disabled. Run the following commands in Bash.

```bash
export ZECTIFY_LIVE=0 ZECTIFY_LOCAL_REVIEW=0
python -m uvicorn specguard.cloud:app --host 127.0.0.1 --port 8174 --no-proxy-headers --no-access-log
```

**Configuration compatibility.** Zectify is the product name. The internal Python package remains `specguard`; its CLI, existing storage paths and v1 proof bytes retain their stable identifiers. `ZECTIFY_LIVE` and `ZECTIFY_LOCAL_REVIEW` are aliases of the previous switches `SPECGUARD_LIVE` and `SPECGUARD_LOCAL_REVIEW`. If both names are set, each must be exactly `1` to enable the corresponding feature. A conflicting or invalid value disables it. Other technical environment variables retain their documented names. The original v1 memo prefix remains unchanged so already registered proofs can still be verified.

Open [the local app](http://127.0.0.1:8174/) or [the reviewer screen](http://127.0.0.1:8174/#/proof). Leave live inference disabled. For a live run use [two separate wallet environments](docs/zecd/README.md) and the [sender and reviewer commands](docs/zcash-proof.md#live-testnet-run). Registration is an explicit CLI action. The browser cannot spend wallet funds. The separate [operator guide](docs/overpay.md) covers paid AI orders, usage limits and optional testnet customer checkout.

## 6. Testing

1. Click **Run demo audit**. Expect five requirements, four findings, one contradiction and incomplete semantic coverage.
2. Click **Create commitment** on the overview, then **Create commitment** in Proof. Download the source, audit.json and opening.json. The local result must say **Verified locally**.
3. Click **Change one byte**. Expect a matching original and rejected copies of the first source and JSON. Expand the memo preview. No transaction is sent.
4. In a fresh reviewer tab select the downloaded files and press **Verify files**. A valid opening provides only a local match. A TXID alone never produces a confirmed result. For live verification replace the opening with the registered receipt and explicitly check via the reviewer wallet.
5. Run the following from the repository root in a second activated terminal.

```bash
python -m scripts.proof_demo
python -m pytest -q tests/test_api.py tests/test_proof.py tests/test_proof_rpc.py
python -m pytest -q
npm --prefix frontend test
npm --prefix frontend run typecheck
npm --prefix frontend run e2e
```

For browser checks install Playwright Chromium or set `SPECGUARD_BROWSER=chrome` to use installed Chrome. The Windows test helper in [validation](docs/validation.md) handles server cleanup. The rehearsal reuses its own ignored bundle. Exit 0 means the original matched and both deliberately changed copies failed. The negative controls individually return 2. Wallet tests use simulated responses, including a reorg, self-transfer, expired transaction, disabled memo retrieval and wrong TXID.

## 7. Project Limitations

- The live testnet run succeeded with two separately initialized wallets controlled by one operator; an independently operated reviewer and recovery from an unknown send have not been exercised live. Paid Overpay orders and merchant checkout remain unverified. Automated wallet and provider tests use doubles.
- The offline engine uses deterministic checks and source retrieval. Semantic roles and the critic require explicit live consent. All findings still require human review.
- Windows PDF parsing now uses a resource-limited subprocess. Its user account retains normal OS permissions. Use text-based PDFs or supply a transcription.
- Preserve the exact export and nonce. Re-exporting or converting line endings can invalidate a match. After an uncertain send, reconcile the existing receipt with wallet history before any retry.
- Browser verification checks the byte commitment. The Python CLI additionally validates the complete audit schema. Use a private authenticated channel to exchange receipts and verify the recipient address independently.

## 8. Demo

[Local rehearsal and submission checklist](docs/demo.md) · [Mobile preview](docs/screenshots/workspace-mobile.png) · [Synthetic bank specification](benchmarks/fixtures/bank-audit.md)

The original SpecGuard AI parser, UI, audit pipeline and Copilot were reused. The current workspace adds the approved SAMRUK ZEC mesh, proof-driven expressions, independent browser-to-CLI handoff tests, offline clarification and conflict lookup, Windows PDF limits and optional Overpay orders and merchant checkout. Codex assisted with implementation and testing. See [the release notes](docs/release.md) for the evidence boundary and third-party attribution.

## 9. Reproduce the public network checks

After the standard installation, run these commands from the root. The extra dependencies are optional for the offline demo.

```bash
python -m pip install -r requirements-probe.txt
python -m scripts.network_check both
```

Use `testnet` or `overpay` instead of `both` to isolate failures. This sends empty public gRPC requests to testnet.zec.rocks and a public listing GET to Overpay. These services see connection metadata. No credentials, files, proof values or wallet information are submitted. The testnet check compares server-reported heights and network identity. It cannot independently establish chain freshness or transaction inclusion. The catalog check validates model availability, pricing mode and authorization bounds. It cannot verify a developer account or inference delivery.

If the original operation expired after a successful broadcast, use the [read-only recovery instructions](docs/zcash-proof.md#recover-a-receipt) before considering another send. See [current test evidence](PROJECT_STATUS.md) and [third-party notices](frontend/public/THIRD-PARTY-NOTICES.txt).
