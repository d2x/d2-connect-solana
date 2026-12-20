import { WalletError } from "./errors.js";

export type FeatureName =
  | "standard:connect"
  | "solana:signMessage"
  | "solana:signAndSendTransaction";

const METHOD_OF_FEATURE: Readonly<Record<FeatureName, string>> = {
  "standard:connect": "connect",
  "solana:signMessage": "signMessage",
  "solana:signAndSendTransaction": "signAndSendTransaction",
};

const ED25519_PUBLIC_KEY_BYTES = 32;
const ED25519_SIGNATURE_BYTES = 64;

export type StandardWallet = {
  readonly name: string;
  readonly icon: string;
  readonly chains: readonly string[];
  readonly source: Readonly<Record<string, unknown>>;
};

export type StandardAccount = {
  readonly address: string;
  readonly publicKey: Uint8Array;
  readonly chains: readonly string[];
  readonly source: Readonly<Record<string, unknown>>;
};

export type WalletMethod = (input: unknown) => Promise<unknown>;

export function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null;
}

function isStringList(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isSolanaChain(chain: string): boolean {
  return chain.startsWith("solana:");
}

function methodOf(
  features: unknown,
  [feature, name]: readonly [string, string],
): WalletMethod | null {
  const entry = isRecord(features) ? features[feature] : null;
  const method = isRecord(entry) ? entry[name] : null;
  if (!isRecord(entry) || typeof method !== "function") {
    return null;
  }
  return (input) => Promise.resolve(Reflect.apply(method, entry, [input]));
}

function hasEveryFeature(features: unknown): boolean {
  return Object.entries(METHOD_OF_FEATURE).every((pair) => methodOf(features, pair) !== null);
}

export function readSolanaWallet(value: unknown): StandardWallet | null {
  if (!isRecord(value)) {
    return null;
  }
  const { name, icon, chains, features } = value;
  const isUsable =
    typeof name === "string" &&
    typeof icon === "string" &&
    isStringList(chains) &&
    chains.some(isSolanaChain) &&
    hasEveryFeature(features);
  return isUsable ? { name, icon, chains, source: value } : null;
}

export function readMethod(wallet: StandardWallet, feature: FeatureName): WalletMethod {
  const method = methodOf(wallet.source["features"], [feature, METHOD_OF_FEATURE[feature]]);
  if (!method) {
    throw new WalletError("feature_missing");
  }
  return method;
}

function readAccount(value: unknown): StandardAccount {
  if (!isRecord(value)) {
    throw new WalletError("bad_reply");
  }
  const { address, publicKey, chains } = value;
  const isValid =
    typeof address === "string" &&
    address.length > 0 &&
    publicKey instanceof Uint8Array &&
    publicKey.length === ED25519_PUBLIC_KEY_BYTES &&
    isStringList(chains);
  if (!isValid) {
    throw new WalletError("bad_reply");
  }
  return { address, publicKey, chains, source: value };
}

export function readConnectReply(reply: unknown): StandardAccount {
  const accounts = isRecord(reply) ? reply["accounts"] : null;
  if (!Array.isArray(accounts)) {
    throw new WalletError("bad_reply");
  }
  if (accounts.length === 0) {
    throw new WalletError("no_account");
  }
  return readAccount(accounts[0]);
}

export function isSignature(value: unknown): value is Uint8Array {
  return value instanceof Uint8Array && value.length === ED25519_SIGNATURE_BYTES;
}

export function readFirstOutput(reply: unknown): Readonly<Record<string, unknown>> {
  const first: unknown = Array.isArray(reply) ? reply[0] : null;
  if (!isRecord(first)) {
    throw new WalletError("bad_reply");
  }
  return first;
}

export function isAccountChain(account: StandardAccount, chain: string): boolean {
  return isSolanaChain(chain) && account.chains.includes(chain);
}
