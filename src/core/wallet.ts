import { askWallet } from "./ask.js";
import { createSession, readLiveMethod, type Session, type WalletSource } from "./session.js";
import { readConnectReply } from "./shape.js";

export type Wallet = {
  readonly name: string;
  readonly icon: string;
  readonly chains: readonly string[];
  readonly connect: () => Promise<Session>;
};

async function connect(source: WalletSource): Promise<Session> {
  const method = readLiveMethod(source, "standard:connect");
  const account = readConnectReply(await askWallet(() => method({})));
  return createSession({ ...source, account });
}

export function createWallet(source: WalletSource): Wallet {
  return Object.freeze({
    name: source.wallet.name,
    icon: source.wallet.icon,
    chains: source.wallet.chains,
    connect: () => connect(source),
  });
}
