# Zectify architecture

```mermaid
flowchart LR
    Browser["React workspace"] -->|"Audit inputs, session token"| API["Local REST API"]
    API --> Store["Session memory · 1 hour"]
    Store --> Parser["Text ingestion or bounded PDF worker"]
    CLI["Python CLI"] --> Parser
    Parser --> Rules["Requirements, rules and exact evidence"]
    Rules -->|"Live consent only"| Roles["Semantic roles and separate critic pass"]
    Roles -->|"Server budget and deadline"| Provider["DeepSeek or Overpay → model provider"]
    Roles --> Verify["Quote and reference validation"]
    Rules --> Verify
    Verify --> Model["Pydantic AuditResult"]
    Model --> Export["Markdown and exact JSON"]
    Export --> Bytes["Browser or CLI v1 commitment"]
    Bytes --> Private["Private files, report and opening"]
    Bytes -->|"Explicit CLI registration"| Sender["Sender zecd · testnet"]
    Sender -->|"Version and commitment only"| Memo["Shielded memo"]
    Private --> Reviewer["Independent local byte check"]
    Reviewer -->|"Optional TXID and commitment"| Wallet["Reviewer zecd · testnet"]
    Memo --> Wallet
    Payment["Customer testnet payment"] --> Merchant["Merchant zecd · read-only check"]
    Merchant -->|"Matched invoice + consent + operator approval"| CLI
```

## Trust boundaries

- **Audit.** Selecting a file uploads it to the configured server. For the local launcher this is loopback. Offline means no inference provider. The API keeps up to 24 in-memory sessions for one hour each, six documents and six audits per session, four documents per audit and four attachments per job. A fresh audit gets a new session. Quitting the server clears memory. Downloaded files remain under your control.
- **PDF.** The parent supplies a minimal environment, temporary input/output files, process monitoring and a wall deadline. Windows uses a Job Object with a 384 MiB memory limit, one process and ten seconds of user CPU. Failure to set limits stops parsing. This worker runs as the current OS user. It provides resource containment without a separate file or network security boundary. No OCR.
- **AI.** Document contents enter prompts as untrusted data. Semantic roles have structured contracts. The critic is a separate call, potentially to the same model. The server rechecks quotations, reference IDs and omission scopes. An exact quote supports provenance, while the inference may still be wrong. Proposed revisions remain drafts. Use fresh consent before processing private material. See [Overpay](overpay.md).
- **Proof.** Browser verification hashes selected bytes locally. The optional loopback check sends a session credential, TXID and commitment. The independently operated reviewer checks incoming direction, pool, exact memo and current confirmation. The Python CLI also parses the full report schema. A replacement bundle with a replacement opening could match itself. Authenticate the original receipt or compare against an independently trusted wallet record.
- **Privacy.** Exchange private files over a separate authenticated channel. Keep actual documents and wallet files outside source control and cloud-synced folders. The commitment is visible to the memo participants and appropriate viewing-key holders. Upstream light servers may observe metadata. The merchant flow uses its own wallet and invoice namespace. No software in this demo certifies legal ownership.
- **Operational scope.** Run one trusted operator per loopback server, one API worker and separate wallet roles. The live developer API has anonymous session creation with a shared budget. Never expose it as a public paid service. The public build entry point refuses live inference.

## Source compatibility

The checked-in OpenAPI contract and TypeScript client expose the optional provider name in the session response only. The CLI and browser use the same AuditResult schema. Browser **Download JSON** and Proof share the exact serializer. CLI and browser exports can have different byte formatting. Keep each with its own opening. The v1 wire format and the reference wire module were left unchanged. See the [protocol](zcash-proof.md#wire-format-v1).
