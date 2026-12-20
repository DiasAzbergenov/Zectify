# Local validation record

Windows · Python 3.12.16 · Node 22.23.4 · npm 10.9.9 · Chrome desktop and emulated mobile · December 20, 2026

## Earlier repository assessment

The supplied folder held the Windows launcher and a separate macOS reviewer brief. The launcher identified the working checkout on branch `feat/local-review` at **40714b08902e0c211a1671d4d01754b552ffda7b**. That is the starting point, not the submission revision. This working copy includes the original outstanding changes to App, ProofView and browser tests, plus the local operating guide. No Git repository was initialized and the original checkout was not edited.

The project already supported a shared audit model, role-based semantic checks, an offline rules engine, independent review, deterministic v1 checks and a testnet adapter. The original presentation described SpecGuard AI and an earlier mascot. The approved new asset package contains the GLB, offline viewer and companion geometry. The application uses the matching mesh from the package with an adapted WebGL renderer and a fallback rendered from the same Dias mesh. It retains the 13 audit/Copilot states and separates browser proof outcomes.

The main gaps were Windows PDF failures, an offline word search that missed common review questions, disconnected proof expressions, a dark interface, DeepSeek-only routing, no merchant checkout and no live chain evidence. Work proceeded from baseline proof checks through auditing, provider and testnet checkout, UX, regression and a private handoff rehearsal. No live wallet was required to validate local behavior.

## Results

| Check | Outcome |
| --- | --- |
| Proof and RPC suite before and after | 22 passed each time. Wallet and chain responses were simulated. |
| Python regression suite | 199 passed. One existing FastAPI test client deprecation warning. |
| Ruff | Lint and formatting passed across 72 Python files. |
| Contract regeneration | Only optional session provider metadata changed. AuditResult schema unchanged. Repeated TypeScript generation was byte-identical. |
| Frontend | 66 tests passed. Type checking and production build passed. |
| Chrome with real local API | 45 passed. Includes all 13 original states and two new browser-to-CLI handoff cases. |
| Launcher and production bundle | Desktop 1440 × 900 and mobile 390 × 844. WebGL rendered on both. The real offline demo and all three tamper outcomes completed with no horizontal overflow on overview or proof. |
| Local verification | Original accepted. Source substitution and JSON whitespace substitution rejected independently. |
| Simulated wallet verification | Simulated success, rejection, expired and missing transactions, reorg, disabled memos, self-transfer and unavailable wallet covered. |
| Live transaction | Broadcast and confirmed at block 4,766,605. |
| Live testnet memo | Separate recipient wallet matched the incoming Ironwood memo, 2 confirmations observed, both tamper controls rejected. See [live record](testnet-evidence.md). |
| Customer payment and Overpay | Test doubles only. No order, balance query, credit spend or live invoice was made. Both spend-limit refusal formats stop the audit. |

The extra handoff test uploads two synthetic files, asks Copilot about the conflict, downloads the sources, report and opening, and calls the Python CLI on the browser's exact bytes. A new browser context loads the reviewer, goes offline, rejects reordered sources, accepts corrected order, then rejects both edits. No reviewer file upload or API call occurs. The underlying Python v1 implementation and reference wire file match the original checkout byte for byte.

## Reproduce

From a fresh installation using the [README](../README.md), leave live inference and wallet review disabled. Use separate local ports for test servers. No live credentials are required.

```bash
python -m pytest -q tests/test_proof.py tests/test_proof_rpc.py
python -m scripts.proof_demo
python -m pytest -q --tb=short
python -m ruff check .
python -m ruff format --check .
python -m scripts.export_contracts
npm --prefix frontend run gen:api
npm --prefix frontend test
npm --prefix frontend run typecheck
npm --prefix frontend run build
npm --prefix frontend run e2e
```

On Windows, an initial Playwright-managed server run finished its assertions but hung during shutdown. For the final run the API and Vite were started separately, using `SPECGUARD_PRESTARTED=1` and `SPECGUARD_BROWSER=chrome`. [The helper](../scripts/test-browser.ps1) automates this approach. Run `pwsh -File scripts/test-browser.ps1` from the project root with Chrome installed, a local Python virtual environment and frontend dependencies installed. To choose a different installed interpreter set `SPECGUARD_PYTHON` to its absolute path in that shell. No traces are saved by the test runner. Only use synthetic inputs.

At the time of this earlier check the working folder was a source snapshot. Git status and diff checks were made against the launcher’s original checkout, and generated contracts were compared directly with those files. A judge-accessible commit, demo video and any live evidence still require separate authorization.
