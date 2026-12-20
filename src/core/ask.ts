import { WalletError } from "./errors.js";
import { isRecord } from "./shape.js";

const USER_REJECTED_STANDARD_CODE = 4001000;

function isUserRejection(error: unknown): boolean {
  const context = isRecord(error) ? error["context"] : null;
  return (
    isRecord(error) &&
    error["name"] === "WalletStandardError" &&
    isRecord(context) &&
    context["__code"] === USER_REJECTED_STANDARD_CODE
  );
}

export async function askWallet(request: () => Promise<unknown>): Promise<unknown> {
  try {
    return await request();
  } catch (error) {
    const code = isUserRejection(error) ? "user_rejected" : "wallet_failed";
    throw new WalletError(code, { cause: error });
  }
}
