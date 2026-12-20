# Zectify engineering rules

Zectify proves that an ordered source bundle and its exact audit JSON
were the files registered for review. It is a testnet-only Zcash extension of
an evidence-grounded requirements-audit workspace. The integrity claim is
narrow: byte-level bundle consistency and, after an independent wallet check,
memo inclusion and current confirmation. Never claim audit correctness,
authorship, finality, or a live transaction that has not been independently
verified.

## Read before making a change

1. Read `README.md`, `docs/zcash-proof.md`, and the affected test file.
2. Identify whether the work is frontend, audit service, proof protocol, wallet
   adapter, API contract, documentation, or test infrastructure.
3. State the files to change, acceptance criteria, and exact checks before
   implementation. Keep unrelated cleanup out of the change.

## Architecture and ownership

| Area | Primary paths | Rules |
| --- | --- | --- |
| Audit domain | `specguard/core.py`, `rules.py`, `ingest.py`, `report.py` | Preserve source coordinates, requirement IDs, evidence and incomplete-mode truthfulness. |
| HTTP and cloud | `specguard/api.py`, `service.py`, `cloud.py`, `http_models.py` | Keep session ownership, limits and same-origin routing intact. |
| Proof protocol | `specguard/proof.py`, `specguard/reference_wire.py` | The v1 wire format is compatibility-sensitive. Do not reorder, normalize, or silently reinterpret bytes. |
| Zcash adapter | `specguard/reference_wire.py`, `docs/zecd/` | Testnet only. Wallet RPC is explicit. Registration is never automatic. |
| Frontend | `frontend/src/` | React UI consumes typed client contracts only; browser verification stays local-first. |
| Contracts | `contracts/`, `scripts/export_contracts.py` | Regenerate after public API changes and keep frontend types synchronized. |

## Non-negotiable safety rules

- Do not use mainnet, send a transaction, create a wallet, expose a wallet
  credential, or alter Zcash address/receipt data without the owner's explicit
  per-action approval.
- Never put RPC cookies, wallet URLs, API keys, `.env` values, openings,
  receipts, source documents, reports, or browser exports in Git, logs, test
  snapshots, screenshots, or frontend bundles.
- The browser may hash selected local files and may send only the documented
  `txid` and commitment to the loopback reviewer endpoint. It must never gain a
  spending endpoint or send source bytes, report bytes, nonce, opening, or
  wallet credentials to a server.
- Keep `ZECTIFY_LIVE=0` (or the legacy `SPECGUARD_LIVE=0`) unless an owner separately authorizes paid inference.
  Never spend provider credits to debug, demo, test, or improve a UI.
- Validate session ownership before expensive reads. Bound file size, parsing,
  text extraction, context, memory, queueing, timeout and retained state.
- Do not claim a testnet proof is confirmed until an independent reviewer
  wallet verifies an incoming shielded memo and at least one current
  confirmation. A TXID, local commitment, simulated RPC response, or sender
  wallet observation is not confirmation.

## Professional frontend rules

- Preserve the approved Zectify visual system and existing mascot. Improve
  hierarchy, spacing, responsive layout, states, and accessibility without
  replacing the product identity with a generic dashboard.
- Test desktop and mobile in a real browser. No horizontal overflow, clipped
  controls, hover-only actions, focus traps, or colour-only meaning.
- Every interactive control needs an accessible name, keyboard operation,
  visible focus and a clear disabled/loading/error state. Respect
  `prefers-reduced-motion`.
- Keep the proof journey understandable: **local byte match → explicit sender
  registration → independent reviewer confirmation**. Never collapse these
  states into one green "verified" message.
- Show privacy facts beside proof actions: files stay local/off-chain; the
  opening is private; the memo contains only the version and commitment.
- Use typed `frontend/src/api/client.ts` methods. Do not invent routes, cast
  unknown payloads blindly, or use mock findings in production paths.
- Sanitize model-produced Markdown. Do not inject raw HTML.
- For visual changes, include an actual browser screenshot or Playwright
  assertion that demonstrates the intended state.

## Professional backend and protocol rules

- The CLI, REST API and browser client share the same audit and proof semantics.
  Do not add a convenience route that bypasses evidence, schema validation,
  authorization, or budget controls.
- Treat source and report bytes as opaque for proof construction. Preserve audit
  source order and exact line endings. A one-byte change must produce a mismatch.
- Version the proof format explicitly. Any v1 compatibility change requires an
  architect review, published migration rationale and vectors proving old/new
  behavior; otherwise, create v2.
- Handle pending, failed, reorged, self-transfer, transparent-pool, wrong-memo,
  expired and unknown-transaction states explicitly. Fail closed.
- Expose redacted diagnostics only. Never return RPC authorization, raw wallet
  responses, document contents, provider data, or filesystem paths in errors.
- Public API changes require schema changes in `contracts/`, generated frontend
  types, a backend test, and a frontend integration test.

## Required engineering loop

For each bounded task:

1. Reproduce or inspect the current behavior through the public entry point.
2. Make the smallest compatible change.
3. Add one focused regression for the changed rule or bug.
4. Run the affected unit/API/browser check.
5. Run the relevant quality gate below.
6. Report changed files, exact commands, real pass/fail counts, screenshots or
   artifacts, remaining risks and whether a live wallet/provider call occurred.

Never delete or weaken a failing test to obtain green output. Never describe a
mock, fixture or simulated wallet as live evidence.

## Quality gates

### Backend, audit, protocol, API, or security change

```bash
python -m pytest -q
python -m ruff check .
python -m ruff format --check .
python -m scripts.export_contracts
git diff -- contracts/ frontend/src/api/schema.d.ts
```

For proof or wallet work, also run at least:

```bash
python -m pytest -q tests/test_proof.py tests/test_proof_rpc.py
python -m scripts.proof_demo
```

### Frontend or visual workflow change

```bash
npm --prefix frontend test
npm --prefix frontend run typecheck
npm --prefix frontend run build
npm --prefix frontend run e2e
```

Run only serial browser suites if they share screenshots, traces, ports or test
data. A UI test that uses a mocked API does not replace an offline backend
workflow check.

### Before review

```bash
git diff --check
git status --short
```

Describe any unrun required command and why. Do not merge, force-push, deploy,
publish, change access, spend money or run paid inference without explicit
owner approval.

## Task routing and escalation

- Use one worker by default, with an isolated ownership area.
- Use a frontend specialist for UI, accessibility, mascot and Playwright work.
- Use a backend specialist for parser, API, CLI and report behavior.
- Use a security reviewer for secrets, uploads, sessions, browser/server trust
  boundaries and wallet/RPC work.
- Escalate protocol changes, conflicting product requirements, persistent
  failures after two focused attempts, or any possible fund/wallet impact to a
  principal architect.
- The lead integrates contracts and performs the final security and release
  review. Do not recursively delegate routine work.

## Zectify continuation
Start with HANDOFF.md and PROJECT_STATUS.md. Maintain TASKS.md, DECISIONS.md and SUBMISSION_CHECKLIST.md at milestones. Keep Dias unchanged. Run public diagnostics separately from offline tests. Do not create wallets, perform transactions, incur costs, publish, change licensing or upload the video without explicit authorization. Treat recovery receipts as private. Use the offline test suite for wallet flows unless separately authorized.
