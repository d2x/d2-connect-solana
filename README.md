# d2-connect-solana

> **In active development. Not complete, not tested, not ready for use.** See [Status](#status).

A small library that connects Solana wallets to a web app through the Wallet Standard. It has no dependencies. It finds the wallets registered on the page, connects, asks a wallet to sign a message, and asks a wallet to sign and send a transaction. It never holds a key, builds a transaction, or talks to the network.

It ships a framework-free core and an optional React layer made of hooks only.

## Status

**Not ready for use.** This library is in active development. It is not complete, it has not been tested against real wallets, and it has no release. Do not use it in an application yet.

Nothing is implemented so far. This repository holds the tooling and the rules; both entry points are empty and the public interface snapshot is empty. The usage below is the planned interface and will change before the first release.

## Install

```sh
pnpm add d2-connect-solana
```

React is an optional peer dependency, needed only for `d2-connect-solana/react`.

## Usage (planned, not implemented)

```ts
import { connectWallet, listWallets, signMessage } from "d2-connect-solana";

const wallets = listWallets();
const session = await connectWallet(wallets[0]);
const signed = await signMessage(session, new TextEncoder().encode("hello"));
```

```ts
import { useWallets } from "d2-connect-solana/react";
```

## Public interface

Every export is documented here with one example. The list is empty until the first feature lands.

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
