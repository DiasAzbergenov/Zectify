# Zectify release notes

Zectify helps a bank, its contractor and a reviewer agree on the exact requirements behind an audit. A discrepancy can trigger a new review before development or procurement. The reference workflow uses only synthetic materials. There is no external account requirement for this workflow.

## What the reviewer can verify

| Action | Evidence | Boundary |
|---|---|---|
| Upload bank-audit.md and bank-performance.txt | Seven requirements, five findings, one conflicting pair | Rule coverage is partial. Readiness remains undetermined. |
| Inspect the conflict, Source and highlighted text | RK-101 sets an 80,000 KZT floor and RK-102 a 50,000 KZT ceiling | The quotations support the calculation. Human review is still needed. |
| Check the unresolved deadline and ask Dias which requirements conflict | Placeholder and cited passages | The offline answer uses retrieval. No model is called. |
| Download Markdown and JSON, then open Document proof | Markdown for reading, exact JSON for verification | The Markdown itself is outside the commitment. |
| Create and hand off the exact bundle | Fresh randomness, ordered bytes, 83-byte memo preview | A local match does not show network registration. |
| Verify in a separate browser session after going offline | Same bytes accepted, reordered or modified inputs rejected | A fresh browser session is not an independently operated wallet. |
| Inspect the registration instructions | CLI only, testnet only | No live send or wallet result is included. |
| Check a pending or confirmed receipt | Simulated tests cover wrong memo, transaction mismatch, self-transfer and changing confirmation count | A real independent wallet must decrypt a matching incoming note and check the current chain. Never infer finality. |

A live testnet rehearsal has since succeeded. See [the evidence](testnet-evidence.md). The memo makes it possible for a recipient to compare the locally computed commitment against a shielded record received independently of the file transfer. Files, reports and private verification material stay out of the memo. Registration requires a funded sender and a separate recipient, with explicit approval for each wallet operation. See [the protocol](zcash-proof.md) and [wallet setup](zecd/README.md).

## Attribution and redistribution

The parser, review engine and initial web workspace come from [SpecGuard AI](https://github.com/DiasRamazanov/specguard-ai) as credited in the README. The golden Dias artwork uses the supplied SAMRUK mesh. The proof, reviewer, offline demonstration and optional merchant flow are project extensions. OpenAI Codex assisted with engineering, tests and documentation.

The Python stack includes FastAPI, Starlette, Uvicorn, Pydantic and PyMuPDF. The frontend uses React, TypeScript, Vite and the Inter, Manrope and JetBrains Mono fonts distributed through Fontsource. Tests use pytest, Vitest, Testing Library and Playwright. See requirements.lock.txt and frontend/package-lock.json for exact dependencies. Each dependency retains its own license. The optional external zecd wallet and Overpay service are not bundled. The project grants no additional license here. Confirm the rights to redistribute the upstream code, fonts and supplied art before publication.

## Known boundaries

Keep the loopback demo private. The example configuration disables external AI and wallet access. The optional checkout and inference code are separate from the proof and have only simulated test evidence. The Docker context includes the mascot PNGs. A container deployment and real payments have not been tested. No live network result or production security certification is claimed.
