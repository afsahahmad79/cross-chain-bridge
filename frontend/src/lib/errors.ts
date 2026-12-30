import type { Interface } from "ethers";

function readErrorCode(error: unknown): number | string | undefined {
  if (!error || typeof error !== "object") return undefined;
  const candidate = error as {
    code?: number | string;
    error?: { code?: number | string };
    info?: { error?: { code?: number | string } };
    data?: { originalError?: { code?: number | string } };
  };
  return (
    candidate.code ??
    candidate.error?.code ??
    candidate.info?.error?.code ??
    candidate.data?.originalError?.code
  );
}

function extractRevertData(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  const candidate = error as {
    data?: unknown;
    error?: { data?: unknown };
    info?: { error?: { data?: unknown } };
    revert?: { data?: unknown };
  };

  const possible = [
    candidate.data,
    candidate.error?.data,
    candidate.info?.error?.data,
    candidate.revert?.data,
  ];

  for (const value of possible) {
    if (typeof value === "string" && value.startsWith("0x") && value.length >= 10) {
      return value;
    }
  }
  return null;
}

function humanizeRevert(name: string, args: readonly unknown[]): string {
  switch (name) {
    case "NonceAlreadyProcessed":
      return "This transfer was already processed by the bridge.";
    case "OnlyRelayer":
      return "Only the bridge relayer can perform this action.";
    case "ZeroAmount":
      return "Amount must be greater than zero.";
    case "ZeroAddress":
      return "A required address is missing.";
    case "OwnableUnauthorizedAccount":
      return "The connected wallet is not authorized to perform this action.";
    case "ERC20InsufficientBalance":
      return "Insufficient token balance for this transfer.";
    case "ERC20InsufficientAllowance":
      return "Token allowance is too low. Approve the bridge and try again.";
    default: {
      const renderedArgs = args.length > 0 ? ` (${args.map(String).join(", ")})` : "";
      return `Transaction reverted: ${name}${renderedArgs}`;
    }
  }
}

/**
 * Converts wallet, RPC, and contract errors into short, human-readable copy.
 */
export function describeError(
  error: unknown,
  fallback = "Something went wrong. Please try again.",
  iface?: Interface,
): string {
  const code = readErrorCode(error);

  if (code === 4001 || code === "ACTION_REJECTED") {
    return "Request rejected in your wallet.";
  }
  if (code === -32002) {
    return "A wallet request is already pending. Open your wallet to continue.";
  }

  if (iface) {
    const data = extractRevertData(error);
    if (data) {
      try {
        const parsed = iface.parseError(data);
        if (parsed) return humanizeRevert(parsed.name, parsed.args);
      } catch {
        // Not a custom error from this contract; continue with other heuristics.
      }
    }
  }

  if (code === "INSUFFICIENT_FUNDS") {
    return "Insufficient funds to cover network gas for this transaction.";
  }
  if (code === "NETWORK_ERROR" || code === "SERVER_ERROR") {
    return "The network request failed. Check your connection and RPC endpoint.";
  }
  if (code === "TIMEOUT") {
    return "The network request timed out. Please try again.";
  }

  if (error && typeof error === "object") {
    const candidate = error as {
      shortMessage?: unknown;
      reason?: unknown;
      info?: { error?: { message?: unknown } };
      message?: unknown;
    };

    const messages = [
      candidate.shortMessage,
      candidate.reason,
      candidate.info?.error?.message,
      candidate.message,
    ];
    for (const message of messages) {
      if (typeof message !== "string" || !message.trim()) continue;
      if (/user rejected|user denied|rejected the request/i.test(message)) {
        return "Request rejected in your wallet.";
      }
      if (/insufficient funds/i.test(message)) {
        return "Insufficient funds to cover network gas for this transaction.";
      }
      return message.length > 220 ? `${message.slice(0, 217)}...` : message;
    }
  }

  return fallback;
}
