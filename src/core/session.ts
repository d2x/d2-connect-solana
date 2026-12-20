import { askWallet, askWalletNow } from "./ask.js";
import { WalletError } from "./errors.js";
import {
  hasAddress,
  isAccountChain,
  isRecord,
  isSignature,
  parseAccount,
  readEventsOn,
  readFirstOutput,
  readMethod,
  readOptionalMethod,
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

export type SessionChange =
  | { readonly kind: "account_changed"; readonly session: Session }
  | { readonly kind: "disconnected" };

type SessionListener = (change: SessionChange) => void;

export type Session = {
  readonly address: string;
  readonly publicKey: Uint8Array;
  readonly chains: readonly string[];
  readonly signMessage: (message: Uint8Array) => Promise<SignedMessage>;
  readonly signAndSendTransaction: (request: TransactionRequest) => Promise<Uint8Array>;
  readonly subscribe: (listener: SessionListener) => () => void;
  readonly disconnect: () => Promise<void>;
};

export type WalletSource = {
  readonly wallet: StandardWallet;
  readonly isRegistered: () => boolean;
  readonly sessionEnds: Set<() => void>;
};

type SessionSource = WalletSource & { readonly account: StandardAccount };

type SessionState = {
  readonly listeners: Set<SessionListener>;
  isEnded: boolean;
  stopWatching: (() => void) | null;
};

type LiveSession = SessionSource & { readonly state: SessionState; readonly end: () => void };

export function readLiveMethod(source: WalletSource, feature: FeatureName): WalletMethod {
  if (!source.isRegistered()) {
    throw new WalletError("wallet_gone");
  }
  return readMethod(source.wallet, feature);
}

function readSessionMethod(session: LiveSession, feature: FeatureName): WalletMethod {
  if (session.isRegistered() && session.state.isEnded) {
    throw new WalletError("session_ended");
  }
  return readLiveMethod(session, feature);
}

async function signMessage(session: LiveSession, message: Uint8Array): Promise<SignedMessage> {
  const method = readSessionMethod(session, "solana:signMessage");
  const reply = await askWallet(() => method({ account: session.account.source, message }));
  const { signedMessage, signature, signatureType } = readFirstOutput(reply);
  const hasKnownType = signatureType === undefined || signatureType === "ed25519";
  if (!(signedMessage instanceof Uint8Array) || !isSignature(signature) || !hasKnownType) {
    throw new WalletError("bad_reply");
  }
  return { signedMessage, signature };
}

async function signAndSendTransaction(
  session: LiveSession,
  request: TransactionRequest,
): Promise<Uint8Array> {
  const method = readSessionMethod(session, "solana:signAndSendTransaction");
  if (!isAccountChain(session.account, request.chain)) {
    throw new WalletError("chain_unsupported");
  }
  const input = {
    account: session.account.source,
    chain: request.chain,
    transaction: request.transaction,
  };
  const { signature } = readFirstOutput(await askWallet(() => method(input)));
  if (!isSignature(signature)) {
    throw new WalletError("bad_reply");
  }
  return signature;
}

function watchChanges(
  wallet: StandardWallet,
  listener: (properties: unknown) => void,
): (() => void) | null {
  const on = readEventsOn(wallet);
  if (!on) {
    return null;
  }
  const off = askWalletNow(() => on("change", listener));
  if (typeof off !== "function") {
    throw new WalletError("bad_reply");
  }
  return () => {
    askWalletNow(() => Reflect.apply(off, undefined, []));
  };
}

function endSession(session: LiveSession): void {
  const { state } = session;
  state.isEnded = true;
  state.listeners.clear();
  session.sessionEnds.delete(session.end);
  state.stopWatching?.();
}

function nextChange(session: LiveSession, accounts: unknown): SessionChange {
  const account = Array.isArray(accounts) ? parseAccount(accounts[0]) : null;
  if (!account) {
    return { kind: "disconnected" };
  }
  const { wallet, isRegistered, sessionEnds } = session;
  try {
    return {
      kind: "account_changed",
      session: createSession({ wallet, isRegistered, sessionEnds, account }),
    };
  } catch {
    return { kind: "disconnected" };
  }
}

function onWalletChange(session: LiveSession, properties: unknown): void {
  const accounts = isRecord(properties) ? properties["accounts"] : undefined;
  const isUntouched = accounts === undefined || hasAddress(accounts, session.account.address);
  if (session.state.isEnded || isUntouched) {
    return;
  }
  const listeners = [...session.state.listeners];
  session.end();
  const change = nextChange(session, accounts);
  for (const listener of listeners) {
    listener(change);
  }
}

function subscribe(session: LiveSession, listener: SessionListener): () => void {
  if (!session.state.isEnded) {
    session.state.listeners.add(listener);
  }
  return () => {
    session.state.listeners.delete(listener);
  };
}

async function disconnect(session: LiveSession): Promise<void> {
  if (session.state.isEnded) {
    return;
  }
  session.end();
  const method = readOptionalMethod(session.wallet, "standard:disconnect");
  if (method) {
    await askWallet(() => method());
  }
}

export function createSession(source: SessionSource): Session {
  const state: SessionState = { listeners: new Set(), isEnded: false, stopWatching: null };
  const session: LiveSession = { ...source, state, end: () => endSession(session) };
  state.stopWatching = watchChanges(source.wallet, (properties) =>
    onWalletChange(session, properties),
  );
  source.sessionEnds.add(session.end);
  return Object.freeze({
    address: source.account.address,
    publicKey: source.account.publicKey,
    chains: source.account.chains,
    signMessage: (message: Uint8Array) => signMessage(session, message),
    signAndSendTransaction: (request: TransactionRequest) =>
      signAndSendTransaction(session, request),
    subscribe: (listener: SessionListener) => subscribe(session, listener),
    disconnect: () => disconnect(session),
  });
}
