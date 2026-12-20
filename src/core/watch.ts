import { WalletError } from "./errors.js";
import { readSolanaWallet } from "./shape.js";
import { createWallet, type Wallet } from "./wallet.js";

export type WalletList = {
  readonly wallets: () => readonly Wallet[];
  readonly subscribe: (listener: () => void) => () => void;
  readonly stop: () => void;
};

const REGISTER_WALLET_EVENT = "wallet-standard:register-wallet";
const APP_READY_EVENT = "wallet-standard:app-ready";

type Registry = {
  readonly listed: Map<unknown, Wallet>;
  readonly listeners: Set<() => void>;
  snapshot: readonly Wallet[];
  isStopped: boolean;
};

function publish(registry: Registry): void {
  registry.snapshot = Object.freeze([...registry.listed.values()]);
  for (const listener of registry.listeners) {
    listener();
  }
}

function addWallet(registry: Registry, source: unknown): Wallet | null {
  const standard = readSolanaWallet(source);
  if (!standard || registry.isStopped || registry.listed.has(source)) {
    return null;
  }
  const wallet: Wallet = createWallet({
    wallet: standard,
    isRegistered: () => registry.listed.get(source) === wallet,
  });
  registry.listed.set(source, wallet);
  return wallet;
}

function removeWallets(registry: Registry, added: readonly (readonly [unknown, Wallet])[]): void {
  const removed = added.filter(([source, wallet]) => registry.listed.get(source) === wallet);
  for (const [source] of removed) {
    registry.listed.delete(source);
  }
  if (removed.length > 0) {
    publish(registry);
  }
}

function register(registry: Registry, sources: readonly unknown[]): () => void {
  const added = sources.flatMap((source) => {
    const wallet = addWallet(registry, source);
    return wallet ? [[source, wallet] as const] : [];
  });
  if (added.length > 0) {
    publish(registry);
  }
  return () => removeWallets(registry, added);
}

export function watchWallets(): WalletList {
  if (typeof window === "undefined") {
    throw new WalletError("no_window");
  }
  const registry: Registry = {
    listed: new Map(),
    listeners: new Set(),
    snapshot: [],
    isStopped: false,
  };
  const api = Object.freeze({
    register: (...sources: unknown[]) => register(registry, sources),
  });
  const onRegister = (event: Event): void => {
    const callback = "detail" in event ? event.detail : null;
    if (typeof callback === "function") {
      Reflect.apply(callback, undefined, [api]);
    }
  };
  window.addEventListener(REGISTER_WALLET_EVENT, onRegister);
  window.dispatchEvent(new CustomEvent(APP_READY_EVENT, { detail: api }));
  return Object.freeze({
    wallets: () => registry.snapshot,
    subscribe: (listener: () => void) => {
      registry.listeners.add(listener);
      return () => registry.listeners.delete(listener);
    },
    stop: () => {
      registry.isStopped = true;
      registry.listeners.clear();
      window.removeEventListener(REGISTER_WALLET_EVENT, onRegister);
    },
  });
}
