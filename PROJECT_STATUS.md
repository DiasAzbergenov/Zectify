# SAMRUK release evidence | 20 December 2026

## Completed and verified
- Branding update: 221 Python tests passed and 3 Windows-only checks skipped; 67 frontend unit tests, TypeScript check and production build passed. Both configuration aliases and fail-closed conflicts are covered. Offline proof rehearsal accepted the original and rejected both edits. The commitment implementation, reference wire format and generated contracts are unchanged.
- Installed pinned requirements in an isolated Python 3.12 environment, plus optional network probe packages. pip check passed. python -m pytest -q -rs ran 199 passing tests and skipped three Windows-only Job Object tests on Linux. One FastAPI test client deprecation warning. Ruff passed. Regenerated contracts had no content diff.
- python -m scripts.proof_demo accepted the original bundle and rejected both one-byte changes. The 52 targeted wallet, checkout, Overpay and diagnostics tests are included in the backend count. Wallet and paid order tests use doubles.
- npm ci, npm run build and npm test under frontend completed with 67 unit tests passing. The original UI development flow passed 45 browser tests using a Chromium executable override for this Linux runner. The production check initially found that users could select a disabled provider. Production builds now default to offline UI.
- python -m scripts.network_check both returned testnet height 4766442 from testnet.zec.rocks over verified TLS and matched the public Overpay listing for openai/gpt-5-mini. This is one server observation. It does not verify a wallet, account or order.
- Video check for the separate demo file with closing card measured 175.23 seconds including audio. FFmpeg decoded the file without errors.

## Live testnet evidence
- [Confirmed run](docs/testnet-evidence.md): real sender broadcast, separate recipient wallet decryption, 2 confirmations observed, both altered bundles rejected. Two wallets were controlled by the same operator.

## Implemented but unverified against real wallets or operator accounts
- Independent human reviewer control, recovery from a known TXID, merchant checkout, paid inference. Pending, mismatched and self-funded transaction cases are covered by simulated checks.

## Partially implemented / blocked
- The public repository is [DiasAzbergenov/Zectify](https://github.com/DiasAzbergenov/Zectify). Two private temporary testnet wallets were created and used for the confirmed synthetic run. No mainnet sends, paid calls, deployed service or submitted form.
- Production build warns about chunk size. Check rights to the original mesh and code. See DECISIONS.md.
- Final production deployment test on loopback passed all 21 Playwright checks on desktop and emulated mobile, including both formerly failing onboarding cases.
