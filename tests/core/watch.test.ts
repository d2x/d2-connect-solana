import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { watchWallets, type WalletList } from "../../src/core/index.js";

type RegisterApi = { register: (...wallets: object[]) => () => void };

function registerLikeAWallet(wallet: object): () => void {
  const unregisters: (() => void)[] = [];
  const callback = (api: RegisterApi): void => {
    unregisters.push(api.register(wallet));
  };
  const event = Object.assign(new Event("wallet-standard:register-wallet"), { detail: callback });
  window.dispatchEvent(event);
  window.addEventListener("wallet-standard:app-ready", (ready) => {
    if (ready instanceof CustomEvent) {
      callback(ready.detail);
    }
  });
  return () => {
    for (const unregister of unregisters) {
      unregister();
    }
  };
}

function feature(method: string): Record<string, unknown> {
  return { version: "1.0.0", [method]: () => Promise.resolve([]) };
}

function fakeWallet(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    version: "1.0.0",
    name: "Fake Wallet",
    icon: "data:image/svg+xml;base64,PHN2Zy8+",
    chains: ["solana:devnet"],
    accounts: [],
    features: {
      "standard:connect": feature("connect"),
      "solana:signMessage": feature("signMessage"),
      "solana:signAndSendTransaction": feature("signAndSendTransaction"),
    },
    ...overrides,
  };
}

function names(list: WalletList): string[] {
  return list.wallets().map((wallet) => wallet.name);
}

beforeEach(() => {
  vi.stubGlobal("window", new EventTarget());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("fails with no_window where there is no page", () => {
  vi.unstubAllGlobals();
  expect(() => watchWallets()).toThrow(expect.objectContaining({ code: "no_window" }));
});

it("lists a wallet that registered before the app was ready", () => {
  registerLikeAWallet(fakeWallet({ name: "Early" }));
  const list = watchWallets();
  expect(names(list)).toEqual(["Early"]);
  expect(list.wallets()[0]?.chains).toEqual(["solana:devnet"]);
  expect(list.wallets()[0]?.icon).toBe("data:image/svg+xml;base64,PHN2Zy8+");
});

it("lists a wallet that registers after the app is ready and tells subscribers", () => {
  const list = watchWallets();
  const listener = vi.fn();
  list.subscribe(listener);
  registerLikeAWallet(fakeWallet({ name: "Late" }));
  expect(names(list)).toEqual(["Late"]);
  expect(listener).toHaveBeenCalledTimes(1);
});

it("lists a wallet registered twice only once", () => {
  const wallet = fakeWallet();
  const list = watchWallets();
  const listener = vi.fn();
  list.subscribe(listener);
  registerLikeAWallet(wallet);
  const unregisterDuplicate = registerLikeAWallet(wallet);
  unregisterDuplicate();
  expect(names(list)).toEqual(["Fake Wallet"]);
  expect(listener).toHaveBeenCalledTimes(1);
});

it("drops a wallet that unregisters", () => {
  const list = watchWallets();
  const unregister = registerLikeAWallet(fakeWallet());
  const listener = vi.fn();
  list.subscribe(listener);
  unregister();
  unregister();
  expect(list.wallets()).toEqual([]);
  expect(listener).toHaveBeenCalledTimes(1);
});

it("ignores a wallet with no solana chain", () => {
  registerLikeAWallet(fakeWallet({ chains: ["other:mainnet"] }));
  expect(watchWallets().wallets()).toEqual([]);
});

it("ignores a wallet missing a feature we use", () => {
  const features = {
    "standard:connect": feature("connect"),
    "solana:signMessage": feature("signMessage"),
    "solana:signAndSendTransaction": { version: "1.0.0" },
  };
  registerLikeAWallet(fakeWallet({ features }));
  registerLikeAWallet(fakeWallet({ name: "No features", features: null }));
  expect(watchWallets().wallets()).toEqual([]);
});

it("ignores malformed registrations", () => {
  const list = watchWallets();
  window.dispatchEvent(new Event("wallet-standard:register-wallet"));
  const notCallable = Object.assign(new Event("wallet-standard:register-wallet"), { detail: 1 });
  window.dispatchEvent(notCallable);
  registerLikeAWallet(fakeWallet({ name: 7 }));
  registerLikeAWallet(fakeWallet({ chains: "solana:devnet" }));
  registerLikeAWallet(fakeWallet({ icon: null }));
  expect(list.wallets()).toEqual([]);
});

it("ignores a registration of something that is not an object", () => {
  const list = watchWallets();
  const callback = (api: { register: (...wallets: unknown[]) => () => void }): void => {
    api.register("not a wallet");
  };
  window.dispatchEvent(
    Object.assign(new Event("wallet-standard:register-wallet"), { detail: callback }),
  );
  expect(list.wallets()).toEqual([]);
});

it("keeps the same list between changes", () => {
  const list = watchWallets();
  const before = list.wallets();
  expect(list.wallets()).toBe(before);
  registerLikeAWallet(fakeWallet());
  expect(list.wallets()).not.toBe(before);
});

it("stops telling a subscriber that unsubscribed", () => {
  const list = watchWallets();
  const listener = vi.fn();
  const unsubscribe = list.subscribe(listener);
  unsubscribe();
  registerLikeAWallet(fakeWallet());
  expect(listener).not.toHaveBeenCalled();
});

it("ignores new wallets after stop", () => {
  const list = watchWallets();
  const listener = vi.fn();
  list.subscribe(listener);
  list.stop();
  registerLikeAWallet(fakeWallet());
  expect(list.wallets()).toEqual([]);
  expect(listener).not.toHaveBeenCalled();
});

it("ignores a register call made through an old handle after stop", () => {
  const list = watchWallets();
  const handles: RegisterApi[] = [];
  const keepHandle = (api: RegisterApi): void => {
    handles.push(api);
  };
  window.dispatchEvent(
    Object.assign(new Event("wallet-standard:register-wallet"), { detail: keepHandle }),
  );
  list.stop();
  handles[0]?.register(fakeWallet());
  expect(handles).toHaveLength(1);
  expect(list.wallets()).toEqual([]);
});
