import { vi } from "vitest";
import { watchWallets, type Wallet, type WalletList } from "../../src/core/index.js";

type RegisterApi = { register: (...wallets: object[]) => () => void };

export const PUBLIC_KEY = new Uint8Array(32).fill(7);
export const SIGNATURE = new Uint8Array(64).fill(9);
export const ACCOUNT = {
  address: "fake-account",
  publicKey: PUBLIC_KEY,
  chains: ["solana:devnet"],
};

function registerLikeAWallet(wallet: object): () => void {
  const unregisters: (() => void)[] = [];
  const callback = (api: RegisterApi): void => {
    unregisters.push(api.register(wallet));
  };
  window.dispatchEvent(
    Object.assign(new Event("wallet-standard:register-wallet"), { detail: callback }),
  );
  return () => {
    for (const unregister of unregisters) {
      unregister();
    }
  };
}

function fakeFeatures() {
  return {
    connect: vi.fn((_input: unknown): Promise<unknown> => Promise.resolve({ accounts: [ACCOUNT] })),
    signMessage: vi.fn((input: unknown): Promise<unknown> =>
      Promise.resolve([
        { signedMessage: Reflect.get(Object(input), "message"), signature: SIGNATURE },
      ]),
    ),
    signAndSendTransaction: vi.fn((_input: unknown): Promise<unknown> =>
      Promise.resolve([{ signature: SIGNATURE }]),
    ),
  };
}

export type Fake = ReturnType<typeof fakeFeatures> & {
  list: WalletList;
  wallet: Wallet;
  features: Record<string, unknown>;
  unregister: () => void;
};

export function connectFake(extraFeatures: Record<string, unknown> = {}): Fake {
  const methods = fakeFeatures();
  const features: Record<string, unknown> = {
    "standard:connect": { version: "1.0.0", connect: methods.connect },
    "solana:signMessage": { version: "1.1.0", signMessage: methods.signMessage },
    "solana:signAndSendTransaction": {
      version: "1.0.0",
      supportedTransactionVersions: ["legacy", 0],
      signAndSendTransaction: methods.signAndSendTransaction,
    },
    ...extraFeatures,
  };
  const list = watchWallets();
  const unregister = registerLikeAWallet({
    version: "1.0.0",
    name: "Fake Wallet",
    icon: "data:image/svg+xml;base64,PHN2Zy8+",
    chains: ["solana:devnet"],
    accounts: [],
    features,
  });
  const wallet = list.wallets()[0];
  if (!wallet) {
    throw new Error("fake wallet was not listed");
  }
  return { ...methods, list, wallet, features, unregister };
}

export function rejection(): Error {
  return Object.assign(new Error("rejected"), {
    name: "WalletStandardError",
    context: { __code: 4001000 },
  });
}

export const OTHER_ACCOUNT = {
  address: "other-account",
  publicKey: new Uint8Array(32).fill(8),
  chains: ["solana:devnet"],
};

type ChangeListener = (properties: unknown) => void;

export function fakeEvents() {
  const listeners = new Set<ChangeListener>();
  const on = vi.fn((_event: string, listener: ChangeListener): unknown => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  });
  const emit = (properties: unknown): void => {
    for (const listener of listeners) {
      listener(properties);
    }
  };
  return { feature: { version: "1.0.0", on }, on, listeners, emit };
}

export function fakeDisconnect() {
  const disconnect = vi.fn((): Promise<unknown> => Promise.resolve());
  return { feature: { version: "1.0.0", disconnect }, disconnect };
}
