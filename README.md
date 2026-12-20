# d2-connect-solana

> **In active development. Not complete, not tested, not ready for use.** See [Status](#status).

A small library that connects Solana wallets to a web app through the Wallet Standard. It has no dependencies. It finds the wallets registered on the page, connects, asks a wallet to sign a message, and asks a wallet to sign and send a transaction. It never holds a key, builds a transaction, or talks to the network.

It ships a framework-free core and an optional React layer made of hooks only.

## Status

**Not ready for use.** This library is in active development. It is not complete, it has not been tested against real wallets, and it has no release. Do not use it in an application yet.

The core is written and covered by tests that use fake wallets registering through the Wallet Standard window events. It has not been tried with any real wallet, device, or browser; how real wallets behave with it is unverified. The React entry point is empty. The interface below will change before the first release.

## Install

```sh
pnpm add d2-connect-solana
```

React is an optional peer dependency, needed only for `d2-connect-solana/react`.

## Usage

```ts
import { watchWallets, WalletError } from "d2-connect-solana";

const list = watchWallets();
const unsubscribe = list.subscribe(() => render(list.wallets()));

const session = await list.wallets()[0].connect();
const signed = await session.signMessage(new TextEncoder().encode("hello"));
const signature = await session.signAndSendTransaction({
  chain: "solana:devnet",
  transaction: serializedTransactionBytes,
});
```

The library never builds a transaction. Pass the bytes of a transaction your app serialized, and the chain id the wallet should send it on.

## Public interface

### `watchWallets(): WalletList`

Starts listening for wallets. It adds a listener for the `wallet-standard:register-wallet` window event and dispatches `wallet-standard:app-ready`, so wallets that loaded before and after the call are both found. A wallet is listed only if it names at least one chain starting with `solana:` and offers `standard:connect`, `solana:signMessage`, and `solana:signAndSendTransaction`. A wallet registered twice is listed once. Throws `WalletError` with code `no_window` when there is no `window`.

```ts
const list = watchWallets();
```

### `WalletList`

- `wallets(): readonly Wallet[]` returns the wallets listed now. The same array is returned until the list changes.
- `subscribe(listener: () => void): () => void` calls `listener` after every change and returns a function that stops it.
- `stop(): void` stops listening for new wallets and drops every subscriber. Wallets already listed stay usable.

```ts
const unsubscribe = list.subscribe(() => console.log(list.wallets().length));
```

### `Wallet`

`name`, `icon` (a data URI as the wallet gave it), `chains`, and `connect(): Promise<Session>`. `connect` calls the wallet's `standard:connect` and returns a session for the first account the wallet returns.

```ts
const session = await wallet.connect();
```

### `Session`

`address`, `publicKey` (32 bytes), `chains` (the chains the wallet lists for the account), and two methods:

- `signMessage(message: Uint8Array): Promise<SignedMessage>` calls `solana:signMessage`. The result holds `signedMessage`, the bytes the wallet reports it signed, and `signature`, 64 bytes. Verify the signature over `signedMessage`, and check `signedMessage` is the message you sent.
- `signAndSendTransaction(request: TransactionRequest): Promise<Uint8Array>` calls `solana:signAndSendTransaction` with `{ chain, transaction }` and returns the 64 byte transaction signature. The chain must be one the account lists.

```ts
const { signedMessage, signature } = await session.signMessage(message);
```

### `SignedMessage`, `TransactionRequest`

The types of the `signMessage` result and the `signAndSendTransaction` input above.

```ts
const request: TransactionRequest = { chain: "solana:devnet", transaction: bytes };
```

### `WalletError` and `WalletErrorCode`

Every failure is a `WalletError` with a `code`:

| Code                | Meaning                                                                                              |
| ------------------- | ---------------------------------------------------------------------------------------------------- |
| `no_window`         | `watchWallets` was called where there is no `window`.                                                |
| `wallet_gone`       | The wallet unregistered after it was listed.                                                         |
| `feature_missing`   | The wallet no longer offers the feature the call needs.                                              |
| `no_account`        | The wallet connected but returned no account.                                                        |
| `chain_unsupported` | The chain is not a `solana:` chain the account lists.                                                |
| `user_rejected`     | The wallet threw the Wallet Standard user rejection error (`WalletStandardError` with code 4001000). |
| `bad_reply`         | The wallet replied with something of the wrong shape.                                                |
| `wallet_failed`     | The wallet threw anything else. The original error is the `cause`.                                   |

Whether a given wallet reports a declined request with the Wallet Standard rejection error is unverified; a wallet that throws something else produces `wallet_failed`.

```ts
try {
  await session.signMessage(message);
} catch (error) {
  if (error instanceof WalletError && error.code === "user_rejected") {
    showDeclined();
  }
}
```

## Commands

```sh
pnpm install
pnpm check
pnpm test
pnpm build
```

`pnpm check` runs the format check, lint, and typecheck. `pnpm test` runs the enforcement tests, which hold the rules in AGENTS.md.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) first.

## License

MIT
