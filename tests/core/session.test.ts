import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { watchWallets, type Session, type Wallet } from "../../src/core/index.js";

type RegisterApi = { register: (...wallets: object[]) => () => void };

const PUBLIC_KEY = new Uint8Array(32).fill(7);
const SIGNATURE = new Uint8Array(64).fill(9);
const ACCOUNT = { address: "fake-account", publicKey: PUBLIC_KEY, chains: ["solana:devnet"] };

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

type Fake = ReturnType<typeof fakeFeatures> & {
  wallet: Wallet;
  features: Record<string, unknown>;
  unregister: () => void;
};

function connectFake(): Fake {
  const methods = fakeFeatures();
  const features: Record<string, unknown> = {
    "standard:connect": { version: "1.0.0", connect: methods.connect },
    "solana:signMessage": { version: "1.1.0", signMessage: methods.signMessage },
    "solana:signAndSendTransaction": {
      version: "1.0.0",
      supportedTransactionVersions: ["legacy", 0],
      signAndSendTransaction: methods.signAndSendTransaction,
    },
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
  return { ...methods, wallet, features, unregister };
}

function rejection(): Error {
  return Object.assign(new Error("rejected"), {
    name: "WalletStandardError",
    context: { __code: 4001000 },
  });
}

let fake: Fake;

beforeEach(() => {
  vi.stubGlobal("window", new EventTarget());
  fake = connectFake();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function connected(): Promise<Session> {
  return fake.wallet.connect();
}

it("connects to the first account the wallet returns", async () => {
  const session = await connected();
  expect(session.address).toBe("fake-account");
  expect(session.publicKey).toEqual(PUBLIC_KEY);
  expect(session.chains).toEqual(["solana:devnet"]);
  expect(fake.connect).toHaveBeenCalledWith({});
});

it("fails with no_account when the wallet returns no account", async () => {
  fake.connect.mockResolvedValueOnce({ accounts: [] });
  await expect(connected()).rejects.toMatchObject({ code: "no_account" });
});

it.each([
  ["no reply", undefined],
  ["accounts not a list", { accounts: "x" }],
  ["account not an object", { accounts: [1] }],
  ["short public key", { accounts: [{ ...ACCOUNT, publicKey: new Uint8Array(31) }] }],
  ["empty address", { accounts: [{ ...ACCOUNT, address: "" }] }],
  ["chains not a list", { accounts: [{ ...ACCOUNT, chains: null }] }],
])("fails with bad_reply on a malformed connect reply: %s", async (_name, reply) => {
  fake.connect.mockResolvedValueOnce(reply);
  await expect(connected()).rejects.toMatchObject({ code: "bad_reply" });
});

it("fails with user_rejected when the user declines", async () => {
  fake.connect.mockRejectedValueOnce(rejection());
  await expect(connected()).rejects.toMatchObject({ code: "user_rejected" });
});

it("fails with wallet_failed and keeps the cause for any other wallet error", async () => {
  const cause = new Error("boom");
  fake.connect.mockRejectedValueOnce(cause);
  await expect(connected()).rejects.toMatchObject({ code: "wallet_failed", cause });
  fake.connect.mockRejectedValueOnce("plain string");
  await expect(connected()).rejects.toMatchObject({ code: "wallet_failed" });
});

it("fails with feature_missing when the wallet drops a feature after registering", async () => {
  const session = await connected();
  delete fake.features["solana:signMessage"];
  await expect(session.signMessage(new Uint8Array([1]))).rejects.toMatchObject({
    code: "feature_missing",
  });
});

it("fails with wallet_gone once the wallet unregisters", async () => {
  const session = await connected();
  fake.unregister();
  await expect(fake.wallet.connect()).rejects.toMatchObject({ code: "wallet_gone" });
  await expect(session.signMessage(new Uint8Array([1]))).rejects.toMatchObject({
    code: "wallet_gone",
  });
  expect(fake.signMessage).not.toHaveBeenCalled();
});

it("signs a message and returns the bytes the wallet signed", async () => {
  const session = await connected();
  const message = new TextEncoder().encode("hello");
  const signed = await session.signMessage(message);
  expect(signed).toEqual({ signedMessage: message, signature: SIGNATURE });
  expect(fake.signMessage).toHaveBeenCalledWith({ account: ACCOUNT, message });
});

it.each([
  ["not a list", { signature: SIGNATURE }],
  ["empty list", []],
  ["short signature", [{ signedMessage: new Uint8Array(1), signature: new Uint8Array(63) }]],
  ["missing signed bytes", [{ signature: SIGNATURE }]],
  [
    "unknown signature type",
    [{ signedMessage: new Uint8Array(1), signature: SIGNATURE, signatureType: "rsa" }],
  ],
])("fails with bad_reply on a malformed sign reply: %s", async (_name, reply) => {
  const session = await connected();
  fake.signMessage.mockResolvedValueOnce(reply);
  await expect(session.signMessage(new Uint8Array([1]))).rejects.toMatchObject({
    code: "bad_reply",
  });
});

it("accepts an ed25519 signature type", async () => {
  const session = await connected();
  const signedMessage = new Uint8Array([1]);
  fake.signMessage.mockResolvedValueOnce([
    { signedMessage, signature: SIGNATURE, signatureType: "ed25519" },
  ]);
  await expect(session.signMessage(signedMessage)).resolves.toEqual({
    signedMessage,
    signature: SIGNATURE,
  });
});

it("fails with user_rejected when the user declines to sign", async () => {
  const session = await connected();
  fake.signMessage.mockRejectedValueOnce(rejection());
  await expect(session.signMessage(new Uint8Array([1]))).rejects.toMatchObject({
    code: "user_rejected",
  });
});

it("signs and sends a transaction and returns its signature", async () => {
  const session = await connected();
  const transaction = new Uint8Array([1, 2, 3]);
  const signature = await session.signAndSendTransaction({ chain: "solana:devnet", transaction });
  expect(signature).toEqual(SIGNATURE);
  expect(fake.signAndSendTransaction).toHaveBeenCalledWith({
    account: ACCOUNT,
    chain: "solana:devnet",
    transaction,
  });
});

it.each(["solana:mainnet", "other:devnet"])(
  "fails with chain_unsupported for a chain the account does not list: %s",
  async (chain) => {
    const session = await connected();
    const request = { chain, transaction: new Uint8Array([1]) };
    await expect(session.signAndSendTransaction(request)).rejects.toMatchObject({
      code: "chain_unsupported",
    });
    expect(fake.signAndSendTransaction).not.toHaveBeenCalled();
  },
);

it.each([
  ["not a list", { signature: SIGNATURE }],
  ["short signature", [{ signature: new Uint8Array(10) }]],
])("fails with bad_reply on a malformed send reply: %s", async (_name, reply) => {
  const session = await connected();
  fake.signAndSendTransaction.mockResolvedValueOnce(reply);
  const request = { chain: "solana:devnet", transaction: new Uint8Array([1]) };
  await expect(session.signAndSendTransaction(request)).rejects.toMatchObject({
    code: "bad_reply",
  });
});

it("fails with user_rejected when the user declines to send", async () => {
  const session = await connected();
  fake.signAndSendTransaction.mockRejectedValueOnce(rejection());
  const request = { chain: "solana:devnet", transaction: new Uint8Array([1]) };
  await expect(session.signAndSendTransaction(request)).rejects.toMatchObject({
    code: "user_rejected",
  });
});
