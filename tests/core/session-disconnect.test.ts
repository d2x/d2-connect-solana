import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { connectFake, fakeDisconnect, fakeEvents } from "./fake-wallet.js";

beforeEach(() => {
  vi.stubGlobal("window", new EventTarget());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function withBoth() {
  const events = fakeEvents();
  const disconnect = fakeDisconnect();
  const fake = connectFake({
    "standard:events": events.feature,
    "standard:disconnect": disconnect.feature,
  });
  return { fake, events, disconnect };
}

it("calls the wallet's disconnect and ends the session", async () => {
  const { fake, events, disconnect } = withBoth();
  const session = await fake.wallet.connect();
  const listener = vi.fn();
  session.subscribe(listener);
  await session.disconnect();
  expect(disconnect.disconnect).toHaveBeenCalledTimes(1);
  expect(events.listeners.size).toBe(0);
  expect(listener).not.toHaveBeenCalled();
  await expect(session.signMessage(new Uint8Array([1]))).rejects.toMatchObject({
    code: "session_ended",
  });
  const request = { chain: "solana:devnet", transaction: new Uint8Array([1]) };
  await expect(session.signAndSendTransaction(request)).rejects.toMatchObject({
    code: "session_ended",
  });
  expect(fake.signMessage).not.toHaveBeenCalled();
  expect(fake.signAndSendTransaction).not.toHaveBeenCalled();
});

it("is safe to call twice and calls the wallet once", async () => {
  const { fake, disconnect } = withBoth();
  const session = await fake.wallet.connect();
  await Promise.all([session.disconnect(), session.disconnect()]);
  await session.disconnect();
  expect(disconnect.disconnect).toHaveBeenCalledTimes(1);
});

it("ends the session of a wallet without disconnect or events", async () => {
  const fake = connectFake();
  const session = await fake.wallet.connect();
  await expect(session.disconnect()).resolves.toBeUndefined();
  await expect(session.signMessage(new Uint8Array([1]))).rejects.toMatchObject({
    code: "session_ended",
  });
});

it("ends the session even when the wallet's disconnect fails", async () => {
  const { fake, disconnect } = withBoth();
  const cause = new Error("boom");
  disconnect.disconnect.mockRejectedValueOnce(cause);
  const session = await fake.wallet.connect();
  await expect(session.disconnect()).rejects.toMatchObject({ code: "wallet_failed", cause });
  await expect(session.signMessage(new Uint8Array([1]))).rejects.toMatchObject({
    code: "session_ended",
  });
  await session.disconnect();
  expect(disconnect.disconnect).toHaveBeenCalledTimes(1);
});

it("does not call the wallet's disconnect for a session that already ended", async () => {
  const { fake, events, disconnect } = withBoth();
  const session = await fake.wallet.connect();
  events.emit({ accounts: [] });
  fake.list.stop();
  await session.disconnect();
  expect(disconnect.disconnect).not.toHaveBeenCalled();
});

it("leaves other sessions of the same wallet running", async () => {
  const { fake, events } = withBoth();
  const first = await fake.wallet.connect();
  const second = await fake.wallet.connect();
  await first.disconnect();
  expect(events.listeners.size).toBe(1);
  await expect(second.signMessage(new Uint8Array([1]))).resolves.toBeDefined();
});
