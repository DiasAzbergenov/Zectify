# Separate zecd testnet wallets on Linux or WSL

These are setup instructions for reproducing the live test. The [confirmed testnet run](../testnet-evidence.md) used these role configurations with a local network proxy for the workspace and separately initialized wallets.

## Open Ubuntu and prepare Python

From regular Windows PowerShell run `wsl --list --verbose`. Open Ubuntu from Start and finish any [first-launch account setup](https://learn.microsoft.com/en-us/windows/wsl/setup/environment) in private. If Codex gets `Wsl/E_ACCESSDENIED` while Ubuntu works here, use the Ubuntu terminal. The Codex error alone cannot determine whether the distro was initialized.

Start from the repository root in **each** Ubuntu terminal. In WSL, open the checkout in PowerShell and run `wsl -d Ubuntu` to start there, substituting the listed distro name if different. Keep the Windows virtual environment intact. Create a separate Linux environment once per operator.

```bash
umask 077
base="$HOME/.local/share/specguard-proof-testnet"
mkdir -p "$base"
python3.12 -m venv "$base/venv"
source "$base/venv/bin/activate"
python -m pip install -r requirements.lock.txt
command -v zecd
```

Use [zecd with NU8 support](https://zecd.org/quickstart.html#nu8). If needed, install the matching Linux package from the [0.11.0-rc1 release](https://github.com/zecrocks/zecd/releases/tag/v0.11.0-rc1) after verifying its checksum, or build with the Rust toolchain specified in the quickstart using `cargo install zecd --version 0.11.0-rc1`. Check `zecd --version`. An older 0.10.0 build is unsuitable at the NU8 activation height.

## Wallet terminals

Use **one operator per wallet** for independent review. Two wallets run by one operator can rehearse the process but cannot establish independent control. Each operator should use only their own directory and cookie. Never copy a wallet between roles.

The [sender configuration](sender.toml) and [reviewer configuration](reviewer.toml) bind separate loopback ports, enable memo recovery and restrict RPC methods. They use the [zecrocks testnet light server](https://zecd.org/design/zebra-backend.html) over TLS for the synthetic demo. This avoids syncing a full node. Both operators trust the upstream for chain data, and it can observe requests. Independent wallet control does not imply independent chain sources.

In one private terminal per operator, select **one** role. Set `role=reviewer` on the reviewer machine and `role=sender` on the sender machine. Keep the wallet directories on the Linux filesystem outside the repository. Disable terminal recording, shell tracing and screen sharing during initialization. Use a clean shell without inherited `ZECD_*` settings.

```bash
role=reviewer
umask 077
base="$HOME/.local/share/specguard-proof-testnet"
data="$base/$role"
conf="$PWD/docs/zecd/$role.toml"
mkdir -p "$data"
zecd --testnet --datadir "$data" --conf "$conf" chain-info
```

Continue only when the probe succeeds on testnet. The following **one-time** command prints the seed phrase. Run it only in the operator's private, unrecorded terminal. Back up the phrase privately. Keep it out of shell commands, chat, logs and Git. Skip initialization entirely on restart.

```bash
zecd --testnet --datadir "$data" --conf "$conf" init --wallet "$role" >/dev/tty 2>/dev/tty
```

Start the daemon and keep the terminal open. On restart, repeat the role and path setup above and these two commands.

```bash
zecd --testnet --datadir "$data" --conf "$conf" config check &&
  zecd --testnet --datadir "$data" --conf "$conf" run
```

## CLI terminals

In another terminal per operator, from the repository root, activate the Linux environment. Define a polling helper that retries only read-only checks returning pending. Stop with Ctrl+C if necessary.

```bash
umask 077
base="$HOME/.local/share/specguard-proof-testnet"
source "$base/venv/bin/activate"
wait_for_wallet() {
  local rc
  while true
  do
    python -m specguard.proof wallet --role "$1" && return 0
    rc=$?
    [ "$rc" -eq 3 ] || return "$rc"
    sleep 15
  done
}
```

The CLI reads [zecd's authentication cookie](https://zecd.org/rpc/index.html) from disk. Set only the cookie **path**. Existing installations can instead set the matching `SPECGUARD_SENDER_RPC_USER` and `SPECGUARD_SENDER_RPC_PASSWORD` or their `SPECGUARD_VERIFIER_RPC_` equivalents privately. Never supply both authentication mechanisms. Keep URLs wallet-scoped, on loopback, without credentials.

### Reviewer

```bash
export SPECGUARD_VERIFIER_RPC_URL=http://127.0.0.1:18233/wallet/reviewer
export SPECGUARD_VERIFIER_RPC_COOKIE="$base/reviewer/.cookie"
wait_for_wallet verifier &&
  python -m specguard.proof wallet --role verifier --new-address
```

Send only the resulting public `utest1…` address to the sender through the agreed private channel. Keep the wallet running before the sender broadcasts.

### Sender

```bash
export SPECGUARD_SENDER_RPC_URL=http://127.0.0.1:18232/wallet/sender
export SPECGUARD_SENDER_RPC_COOKIE="$base/sender/.cookie"
python -m specguard.proof wallet --role sender
```

Wait for the synced message. An unfunded sender should return 3 with a funding hint. Once synchronized, issue an Orchard Unified Address and display only that public address.

```bash
SENDER_UA=$(python -m specguard.proof wallet --role sender --new-address) &&
  printf '%s\n' "$SENDER_UA"
```

Paste the **sender** address into [Fauzec](https://fauzec.com/), leave the optional memo empty, complete the human check if presented and request free testnet TAZ once. The faucet TXID belongs to funding. The proof registration has its own TXID. Wait for the [wallet's spendability policy](https://zecd.org/rpc/wallet-balances.html) to release the funds. A positive account balance does not guarantee the fee can be paid from a particular pool.

```bash
wait_for_wallet sender
read -r -p "Reviewer's public testnet UA: " REVIEWER_UA
```

Confirm both addresses, then continue with [registration and independent verification](../zcash-proof.md#sender). No setup or preflight command sends a proof. Only the explicit `register` command does that.
