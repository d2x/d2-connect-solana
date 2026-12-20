import { WalletError } from "./errors.js";

type RequiredFeature = "standard:connect" | "solana:signMessage" | "solana:signAndSendTransaction";

export type FeatureName = RequiredFeature | "standard:disconnect";

const METHOD_OF_FEATURE: Readonly<Record<FeatureName, string>> = {
  "standard:connect": "connect",
  "solana:signMessage": "signMessage",
  "solana:signAndSendTransaction": "signAndSendTransaction",
  "standard:disconnect": "disconnect",
};

const REQUIRED_FEATURES: readonly RequiredFeature[] = [
  "standard:connect",
  "solana:signMessage",
  "solana:signAndSendTransaction",
];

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

type WalletFunction = (...input: unknown[]) => unknown;

export type WalletMethod = (...input: unknown[]) => Promise<unknown>;

export function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null;
}

function isStringList(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isSolanaChain(chain: string): boolean {
  return chain.startsWith("solana:");
}

function functionOf(
  features: unknown,
  [feature, name]: readonly [string, string],
): WalletFunction | null {
  const entry = isRecord(features) ? features[feature] : null;
  const method = isRecord(entry) ? entry[name] : null;
  if (!isRecord(entry) || typeof method !== "function") {
    return null;
  }
  return (...input) => Reflect.apply(method, entry, input);
}

export function readOptionalMethod(
  wallet: StandardWallet,
  feature: FeatureName,
): WalletMethod | null {
  const method = functionOf(wallet.source["features"], [feature, METHOD_OF_FEATURE[feature]]);
  return method ? (...input) => Promise.resolve(method(...input)) : null;
}

function hasEveryFeature(features: unknown): boolean {
  return REQUIRED_FEATURES.every(
    (feature) => functionOf(features, [feature, METHOD_OF_FEATURE[feature]]) !== null,
  );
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
  const method = readOptionalMethod(wallet, feature);
  if (!method) {
    throw new WalletError("feature_missing");
  }
  return method;
}

export function readEventsOn(wallet: StandardWallet): WalletFunction | null {
  return functionOf(wallet.source["features"], ["standard:events", "on"]);
}

export function parseAccount(value: unknown): StandardAccount | null {
  if (!isRecord(value)) {
    return null;
  }
  const { address, publicKey, chains } = value;
  const isValid =
    typeof address === "string" &&
    address.length > 0 &&
    publicKey instanceof Uint8Array &&
    publicKey.length === ED25519_PUBLIC_KEY_BYTES &&
    isStringList(chains);
  return isValid ? { address, publicKey, chains, source: value } : null;
}

export function hasAddress(accounts: unknown, address: string): boolean {
  return (
    Array.isArray(accounts) &&
    accounts.some((account) => isRecord(account) && account["address"] === address)
  );
}

export function readConnectReply(reply: unknown): StandardAccount {
  const accounts = isRecord(reply) ? reply["accounts"] : null;
  if (!Array.isArray(accounts)) {
    throw new WalletError("bad_reply");
  }
  if (accounts.length === 0) {
    throw new WalletError("no_account");
  }
  const account = parseAccount(accounts[0]);
  if (!account) {
    throw new WalletError("bad_reply");
  }
  return account;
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
