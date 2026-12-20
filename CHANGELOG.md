# Changelog

## Unreleased

- Add the core: `watchWallets` finds Solana wallets through the Wallet Standard window events, and a listed wallet connects, signs a message, and signs and sends a transaction. Failures are `WalletError` with a code.
- Follow account changes and disconnect: a session subscribes to the wallet's `standard:events` `change` event when offered, `Session.subscribe` reports `SessionChange` (`account_changed` with a new session, or `disconnected`), and `Session.disconnect` ends the session and calls `standard:disconnect` when offered. An ended session fails with the new `session_ended` code. `WalletList.stop` now ends every session made from its wallets.
