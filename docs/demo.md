# SAMRUK · Local rehearsal

**Primary category** — Records & Verification. Allow 2 minutes 40 seconds. The following script works without a wallet or an AI account. Show only the synthetic sample. Keep downloads, private openings, RPC details and account screens out of the recording.

| Elapsed | Show | Say |
| --- | --- | --- |
| 0:00–0:20 | Choose **Start an audit**, select [bank-audit.md](../benchmarks/fixtures/bank-audit.md), leave Offline selected and press **Start audit**. **Run demo audit** is a shortcut with the same five requirements. | “A contractor has two versions of a bank specification. Which one did the reviewer see?” |
| 0:20–0:50 | Open **Conflicts**, choose the limits conflict, then **Source** and click a quotation. | “One rule needs at least 80,000 tenge. Another caps the same request at 50,000. No amount passes both. Here are the actual lines.” |
| 0:50–1:15 | Close the source. Open **Recommendation**, then **Ask Dias**. Ask “Which requirements conflict?” and open its citations. | “The owner decides the correct limit. Offline SPEC uses verified audit records and source search. AI review and the critic were skipped, so coverage is partial.” |
| 1:15–1:45 | Close Copilot. In **Report** choose **Download JSON**. Open **Proof** and **Create commitment**. | “We bind the exact files and report, including whitespace. A private random opening prevents outsiders from testing guesses against the commitment alone.” |
| 1:45–2:25 | Save each source and the opening using the download buttons. In a fresh browser session open **Verify a proof**, choose sources in order, the report and the matching opening. Click **Verify files**. Back in the first tab click **Change one byte**. | “A second browser can check the original with no file upload. Each changed copy fails separately. Nothing has been sent to a wallet.” |
| 2:25–2:40 | Show the memo preview and verification stages. | “Only the version and commitment belong in the shielded memo. A separate wallet must see that incoming memo and a current confirmation. Our local rehearsal proves byte consistency only. It cannot establish authorship, accuracy or legal ownership.” |

For a faster same-device rehearsal select **Review on this device**. This reuses the exact in-memory files and is a local check only. Use [bank-performance.txt](../benchmarks/fixtures/bank-performance.txt) as a second input to show how “quickly” becomes an acceptance question.

## Live evidence collected after the recording

See [the live testnet result](testnet-evidence.md). The recorded local rehearsal predates that run.

After separate authorization and wallet setup, use the [sender and independent reviewer procedure](zcash-proof.md#live-testnet-run) with the browser files from the same audit. Use a previously confirmed testnet run if timing is tight and disclose when it was sent. Show a pending state only if observed. Recheck the recipient's current wallet view before claiming confirmation. If the wallet is unavailable, label the demo local. Never substitute a TXID, a faucet transfer, a payment invoice or a test fixture.

## Submission checklist

According to the [event rules](https://buildz.cash/#faqs), submit by **December 20, 2026 at 23:59 UTC+5**. Publish a screen demonstration of at most three minutes to the official submission topic, tag teammates per [Luma](https://luma.com/eujxqyi8), and include the video link, accessible repository with root README and full reviewed commit hash in the form. Verify current pinned instructions. Use the same video, repository and commit for a separate challenge form only if qualified. The [Overpay challenge](https://buildz.cash/challenge/overpay) calls for a working customer-paid AI service. No live payment or inference is represented by this rehearsal. Do not submit the baseline hash as the final version.
