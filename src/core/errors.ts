export type WalletErrorCode =
  | "no_window"
  | "wallet_gone"
  | "session_ended"
  | "feature_missing"
  | "no_account"
  | "chain_unsupported"
  | "user_rejected"
  | "bad_reply"
  | "wallet_failed";

export class WalletError extends Error {
  readonly code: WalletErrorCode;

  constructor(code: WalletErrorCode, options?: { cause: unknown }) {
    super(code, options);
    this.name = "WalletError";
    this.code = code;
  }
}
