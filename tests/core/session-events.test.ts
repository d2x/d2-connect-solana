import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Session, SessionChange } from "../../src/core/index.js";
import {
  ACCOUNT,
  connectFake,
  fakeEvents,
  OTHER_ACCOUNT,
  SIGNATURE,
  type Fake,
} from "./fake-wallet.js";

let events: ReturnType<typeof fakeEvents>;
let fake: Fake;

beforeEach(() => {
  vi.stubGlobal("window", new EventTarget());
  events = fakeEvents();
  fake = connectFake({ "standard:events": events.feature });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function watched(): Promise<{ session: Session; changes: SessionChange[] }> {
  const session = await fake.wallet.connect();
  const changes: SessionChange[] = [];
  session.subscribe((change) => changes.push(change));
  return { session, changes };
}

function signSomething(session: Session): Promise<unknown> {
  return session.signMessage(new Uint8Array([1]));
}

it("subscribes to wallet changes when the session starts", async () => {
  await watched();
  expect(events.on).toHaveBeenCalledWith("change", expect.any(Function));
  expect(events.listeners.size).toBe(1);
});

it("hands over a session for the new account when the account is switched", async () => {
  const { session, changes } = await watched();
  events.emit({ accounts: [OTHER_ACCOUNT] });
  const [change] = changes;
  if (change?.kind !== "account_changed") {
    throw new Error("expected account_changed");
  }
  expect(change.session.address).toBe("other-account");
  await expect(signSomething(session)).rejects.toMatchObject({ code: "session_ended" });
  await change.session.signMessage(new Uint8Array([1]));
  expect(fake.signMessage).toHaveBeenCalledTimes(1);
  expect(fake.signMessage).toHaveBeenCalledWith(
    expect.objectContaining({ account: OTHER_ACCOUNT }),
  );
  expect(events.listeners.size).toBe(1);
});

it("never sends a transaction with the old account after a switch", async () => {
  const { session } = await watched();
  events.emit({ accounts: [OTHER_ACCOUNT] });
  const request = { chain: "solana:devnet", transaction: new Uint8Array([1]) };
  await expect(session.signAndSendTransaction(request)).rejects.toMatchObject({
    code: "session_ended",
  });
  expect(fake.signAndSendTransaction).not.toHaveBeenCalled();
});

it("reports disconnected and ends the session when the accounts are emptied", async () => {
  const { session, changes } = await watched();
  events.emit({ accounts: [] });
  expect(changes).toEqual([{ kind: "disconnected" }]);
  await expect(signSomething(session)).rejects.toMatchObject({ code: "session_ended" });
  expect(fake.signMessage).not.toHaveBeenCalled();
  expect(events.listeners.size).toBe(0);
});

it.each([
  ["chains only", { chains: ["solana:devnet"] }],
  ["features only", { features: {} }],
  ["nothing", {}],
  ["not an object", null],
  ["the same account again", { accounts: [ACCOUNT] }],
  ["another account added", { accounts: [OTHER_ACCOUNT, ACCOUNT] }],
])("keeps the session on a change that leaves its account: %s", async (_name, properties) => {
  const { session, changes } = await watched();
  events.emit(properties);
  expect(changes).toEqual([]);
  await expect(signSomething(session)).resolves.toEqual({
    signedMessage: new Uint8Array([1]),
    signature: SIGNATURE,
  });
});

it.each([
  ["accounts not a list", { accounts: "x" }],
  ["first account malformed", { accounts: [{ address: "other-account" }] }],
])("reports disconnected when the new accounts cannot be read: %s", async (_name, properties) => {
  const { session, changes } = await watched();
  events.emit(properties);
  expect(changes).toEqual([{ kind: "disconnected" }]);
  await expect(signSomething(session)).rejects.toMatchObject({ code: "session_ended" });
});

it("reports disconnected when the new account cannot be watched", async () => {
  const { changes } = await watched();
  events.on.mockImplementationOnce(() => {
    throw new Error("boom");
  });
  events.emit({ accounts: [OTHER_ACCOUNT] });
  expect(changes).toEqual([{ kind: "disconnected" }]);
});

it("stops telling a listener that unsubscribed", async () => {
  const session = await fake.wallet.connect();
  const listener = vi.fn();
  const unsubscribe = session.subscribe(listener);
  unsubscribe();
  events.emit({ accounts: [] });
  expect(listener).not.toHaveBeenCalled();
});

it("never tells a listener added after the session ended", async () => {
  const { session } = await watched();
  events.emit({ accounts: [] });
  const listener = vi.fn();
  session.subscribe(listener);
  events.emit({ accounts: [OTHER_ACCOUNT] });
  expect(listener).not.toHaveBeenCalled();
});

it("ignores a change the wallet sends after it was told to stop", async () => {
  const kept: ((properties: unknown) => void)[] = [];
  events.on.mockImplementationOnce((_event: string, listener: (properties: unknown) => void) => {
    kept.push(listener);
    return () => false;
  });
  const { session, changes } = await watched();
  await session.disconnect();
  kept[0]?.({ accounts: [] });
  expect(kept).toHaveLength(1);
  expect(changes).toEqual([]);
});

it("unsubscribes from the wallet when the list stops", async () => {
  const { session, changes } = await watched();
  fake.list.stop();
  expect(events.listeners.size).toBe(0);
  await expect(signSomething(session)).rejects.toMatchObject({ code: "session_ended" });
  expect(changes).toEqual([]);
});

it("unsubscribes from the wallet when the wallet unregisters", async () => {
  const { session, changes } = await watched();
  fake.unregister();
  expect(events.listeners.size).toBe(0);
  await expect(signSomething(session)).rejects.toMatchObject({ code: "wallet_gone" });
  await expect(session.disconnect()).resolves.toBeUndefined();
  expect(changes).toEqual([]);
});

it.each([
  ["returns something that is not a function", () => "off", "bad_reply"],
  [
    "throws",
    () => {
      throw new Error("boom");
    },
    "wallet_failed",
  ],
])("fails to connect when the wallet's subscribe %s", async (_name, implementation, code) => {
  events.on.mockImplementationOnce(implementation);
  await expect(fake.wallet.connect()).rejects.toMatchObject({ code });
});

it("cleans up a wallet that reports a change while subscribing", async () => {
  events.on.mockImplementationOnce((_event: string, listener: (properties: unknown) => void) => {
    events.listeners.add(listener);
    listener({ accounts: [] });
    return () => events.listeners.delete(listener);
  });
  const session = await fake.wallet.connect();
  await expect(signSomething(session)).rejects.toMatchObject({ code: "session_ended" });
  fake.list.stop();
  expect(events.listeners.size).toBe(0);
});
