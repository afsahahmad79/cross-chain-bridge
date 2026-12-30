import { formatUnits, parseUnits } from "ethers";

/**
 * Normalizes raw text from the amount field: digits and one decimal point only,
 * no thousands separators, no exponent notation, and a hard decimal limit.
 */
export function sanitizeAmountInput(raw: string, decimals: number): string {
  const cleaned = raw.replace(/,/g, "").replace(/[^\d.]/g, "");
  if (!cleaned) return "";

  const dotIndex = cleaned.indexOf(".");
  const hasDot = dotIndex !== -1;
  const wholeRaw = hasDot ? cleaned.slice(0, dotIndex) : cleaned;
  const whole = wholeRaw.replace(/^0+(?=\d)/, "");

  if (decimals <= 0) {
    return whole || "0";
  }

  if (!hasDot) {
    return whole || "0";
  }

  const fraction = cleaned
    .slice(dotIndex + 1)
    .replace(/\./g, "")
    .slice(0, decimals);

  return `${whole || "0"}.${fraction}`;
}

/**
 * Parses a user-entered decimal amount into base units. Returns null for empty,
 * zero, malformed, or over-precise values.
 */
export function parseAmountInput(input: string, decimals: number): bigint | null {
  const normalized = input.trim();
  if (!normalized || normalized === "." || !/^\d*\.?\d*$/.test(normalized)) {
    return null;
  }

  const [whole, fraction = ""] = normalized.split(".");
  if (fraction.length > decimals) return null;
  if (!whole && !fraction) return null;

  try {
    const parseable = normalized.endsWith(".") ? normalized.slice(0, -1) : normalized;
    const value = parseUnits(parseable.startsWith(".") ? `0${parseable}` : parseable, decimals);
    return value > 0n ? value : null;
  } catch {
    return null;
  }
}

/**
 * Formats a raw base-unit amount for display, grouping thousands and trimming
 * trailing fractional zeros. Fractional digits are truncated, never rounded up.
 */
export function formatTokenAmount(value: bigint, decimals: number, maxFractionDigits = 4): string {
  const raw = formatUnits(value, decimals);
  const [whole, fraction = ""] = raw.split(".");
  const groupedWhole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

  if (maxFractionDigits <= 0 || !fraction) return groupedWhole;

  const trimmedFraction = fraction.slice(0, maxFractionDigits).replace(/0+$/, "");
  return trimmedFraction ? `${groupedWhole}.${trimmedFraction}` : groupedWhole;
}

/**
 * Converts a raw base-unit balance into a plain decimal string suitable for the
 * amount input (no grouping, no trailing zeros).
 */
export function toInputAmount(value: bigint, decimals: number): string {
  const raw = formatUnits(value, decimals);
  if (!raw.includes(".")) return raw;
  return raw.replace(/0+$/, "").replace(/\.$/, "");
}

export function shortenAddress(address: string, chars = 4): string {
  if (!address) return "";
  if (address.length <= chars * 2 + 2) return address;
  return `${address.slice(0, chars + 2)}…${address.slice(-chars)}`;
}

export function formatRelativeTime(timestamp: number, now = Date.now()): string {
  const elapsedSeconds = Math.max(0, Math.floor((now - timestamp) / 1000));

  if (elapsedSeconds < 15) return "Just now";
  if (elapsedSeconds < 60) return `${elapsedSeconds}s ago`;

  const minutes = Math.floor(elapsedSeconds / 60);
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;

  return new Date(timestamp).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}
