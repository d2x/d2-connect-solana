import { askWallet } from "./ask.js";
import { WalletError } from "./errors.js";
import {
  isAccountChain,
  isSignature,
  readFirstOutput,
  readMethod,
  type FeatureName,
  type StandardAccount,
  type StandardWallet,
  type WalletMethod,
} from "./shape.js";

export type SignedMessage = {
  readonly signedMessage: Uint8Array;
  readonly signature: Uint8Array;
};

export type TransactionRequest = {
  readonly chain: string;
  readonly transaction: Uint8Array;
};

export type Session = {
  readonly address: string;
  readonly publicKey: Uint8Array;
  readonly chains: readonly string[];
  readonly signMessage: (message: Uint8Array) => Promise<SignedMessage>;
  readonly signAndSendTransaction: (request: TransactionRequest) => Promise<Uint8Array>;
};

export type WalletSource = {
  readonly wallet: StandardWallet;
  readonly isRegistered: () => boolean;
};

type SessionSource = WalletSource & { readonly account: StandardAccount };

export function readLiveMethod(source: WalletSource, feature: FeatureName): WalletMethod {
  if (!source.isRegistered()) {
    throw new WalletError("wallet_gone");
  }
  return readMethod(source.wallet, feature);
}

async function signMessage(source: SessionSource, message: Uint8Array): Promise<SignedMessage> {
  const method = readLiveMethod(source, "solana:signMessage");
  const reply = await askWallet(() => method({ account: source.account.source, message }));
  const { signedMessage, signature, signatureType } = readFirstOutput(reply);
  const hasKnownType = signatureType === undefined || signatureType === "ed25519";
  if (!(signedMessage instanceof Uint8Array) || !isSignature(signature) || !hasKnownType) {
    throw new WalletError("bad_reply");
  }
  return { signedMessage, signature };
}

async function signAndSendTransaction(
  source: SessionSource,
  request: TransactionRequest,
): Promise<Uint8Array> {
  const method = readLiveMethod(source, "solana:signAndSendTransaction");
  if (!isAccountChain(source.account, request.chain)) {
    throw new WalletError("chain_unsupported");
  }
  const input = {
    account: source.account.source,
    chain: request.chain,
    transaction: request.transaction,
  };
  const { signature } = readFirstOutput(await askWallet(() => method(input)));
  if (!isSignature(signature)) {
    throw new WalletError("bad_reply");
  }
  return signature;
}

export function createSession(source: SessionSource): Session {
  return Object.freeze({
    address: source.account.address,
    publicKey: source.account.publicKey,
    chains: source.account.chains,
    signMessage: (message: Uint8Array) => signMessage(source, message),
    signAndSendTransaction: (request: TransactionRequest) =>
      signAndSendTransaction(source, request),
  });
}
