# Working effectively with Codex on Zectify

Use this guide with `AGENTS.md`. It is designed to stop common agent failures:
large unfocused rewrites, imagined API behavior, visual-only validation,
unbounded wallet actions, and claims based on simulated evidence.

## One-time local setup

Use Python 3.12 and a current Node.js release. Do not copy another developer's
`.venv`, `.env`, wallet configuration or browser profile.

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.lock.txt
npm --prefix frontend ci --no-audit --no-fund
npm --prefix frontend run build
```

Default development is offline. Do not configure DeepSeek credentials or a
wallet merely to run the application or tests.

```bash
python -m uvicorn specguard.cloud:app --host 127.0.0.1 --port 8174 \
  --no-proxy-headers --no-access-log
```

## High-quality task prompt

Paste and complete this template at the start of a task:

```text
Read AGENTS.md, README.md and docs/zcash-proof.md first.

Task: <one measurable outcome>.
Ownership: <frontend / backend / proof protocol / docs / tests>.
Do not modify: <paths or behaviors that must remain stable>.
Acceptance criteria:
1. <observable behavior>
2. <error and boundary behavior>
3. <test evidence>

Before editing, identify affected files, contract impact and the smallest test
plan. Preserve offline mode. Do not use live inference, mainnet, wallet
credentials, transaction registration, deployment, force-push or a merge.
After implementation, run the relevant quality gate and report actual commands,
pass/fail counts, browser evidence and remaining risks.
```

## Design review prompt

```text
Review the changed UI in a real browser at desktop and 390px mobile widths.
Compare it against the existing Zectify identity. Check hierarchy,
spacing, readable evidence/proof states, focus order, keyboard navigation,
reduced motion, empty/loading/error states and no horizontal overflow.
Do not redesign unrelated screens. Make only the smallest improvements that
solve observed problems. Add a focused browser or component regression test.
```

## Proof and wallet review prompt

```text
Treat the v1 proof format as immutable. Inspect existing vectors and tests
before editing. Demonstrate that the original byte sequence validates and that
a one-byte source edit and a one-byte report edit fail. Do not contact any
wallet, RPC service, provider, or mainnet. Report whether every result is
offline, simulated, pending, or independently confirmed.
```

## What a good final report contains

1. Outcome first.
2. Files changed and why.
3. Actual validation commands and counts.
4. Browser screenshots or described observed browser states for visual work.
5. Contract, security, and compatibility impact.
6. Remaining limitation or blocker, including whether live evidence is still
   simulated or pending.

Reject vague reports such as "tests should pass", "the API was updated", or
"the transaction is verified" without the stated evidence.
