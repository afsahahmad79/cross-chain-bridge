import { parseUnits } from "ethers";
import { describe, expect, it } from "vitest";
import {
  formatRelativeTime,
  formatTokenAmount,
  parseAmountInput,
  sanitizeAmountInput,
  shortenAddress,
  toInputAmount,
} from "./format";

describe("sanitizeAmountInput", () => {
  it("strips grouping commas, letters, and extra decimal places", () => {
    expect(sanitizeAmountInput("1,234.5678", 2)).toBe("1234.56");
    expect(sanitizeAmountInput("abc", 18)).toBe("");
    expect(sanitizeAmountInput("12abc.3x4", 18)).toBe("12.34");
  });

  it("keeps only the first decimal point", () => {
    expect(sanitizeAmountInput("1.2.3", 18)).toBe("1.23");
    expect(sanitizeAmountInput(".5", 18)).toBe("0.5");
    expect(sanitizeAmountInput("5.", 18)).toBe("5.");
  });

  it("normalizes leading zeros and handles zero-decimal tokens", () => {
    expect(sanitizeAmountInput("00012.50", 18)).toBe("12.50");
    expect(sanitizeAmountInput("12.34", 0)).toBe("12");
    expect(sanitizeAmountInput(".", 18)).toBe("0.");
    expect(sanitizeAmountInput("", 18)).toBe("");
  });
});

describe("parseAmountInput", () => {
  it("parses decimal inputs into base units", () => {
    expect(parseAmountInput("1.5", 18)).toBe(parseUnits("1.5", 18));
    expect(parseAmountInput(".5", 6)).toBe(parseUnits("0.5", 6));
    expect(parseAmountInput("1.", 18)).toBe(parseUnits("1", 18));
    expect(parseAmountInput("250", 18)).toBe(parseUnits("250", 18));
  });

  it("rejects empty, zero, malformed, and over-precise inputs", () => {
    expect(parseAmountInput("", 18)).toBeNull();
    expect(parseAmountInput(".", 18)).toBeNull();
    expect(parseAmountInput("0", 18)).toBeNull();
    expect(parseAmountInput("0.0", 18)).toBeNull();
    expect(parseAmountInput("abc", 18)).toBeNull();
    expect(parseAmountInput("1,000", 18)).toBeNull();
    expect(parseAmountInput("1e3", 18)).toBeNull();
    expect(parseAmountInput("0.0000000000000000001", 18)).toBeNull();
  });
});

describe("formatTokenAmount", () => {
  it("groups thousands and trims trailing fractional zeros", () => {
    expect(formatTokenAmount(parseUnits("1234.5678", 18), 18)).toBe("1,234.5678");
    expect(formatTokenAmount(parseUnits("1234.5000", 18), 18)).toBe("1,234.5");
    expect(formatTokenAmount(parseUnits("100", 6), 6)).toBe("100");
    expect(formatTokenAmount(0n, 18)).toBe("0");
  });

  it("truncates instead of rounding beyond the display precision", () => {
    expect(formatTokenAmount(parseUnits("1234.56789", 18), 18, 2)).toBe("1,234.56");
    expect(formatTokenAmount(parseUnits("0.00009", 18), 18, 4)).toBe("0");
  });
});

describe("toInputAmount", () => {
  it("produces plain decimal strings suitable for the amount field", () => {
    expect(toInputAmount(parseUnits("100.500", 18), 18)).toBe("100.5");
    expect(toInputAmount(parseUnits("100", 18), 18)).toBe("100");
    expect(toInputAmount(0n, 18)).toBe("0");
  });
});

describe("shortenAddress", () => {
  it("truncates the middle of an address", () => {
    expect(shortenAddress("0x1234567890abcdef1234567890abcdef12345678", 4)).toBe("0x1234…5678");
    expect(shortenAddress("0x1234", 4)).toBe("0x1234");
    expect(shortenAddress("")).toBe("");
  });
});

describe("formatRelativeTime", () => {
  const timestamp = 1_700_000_000_000;

  it("formats recent and past timestamps", () => {
    expect(formatRelativeTime(timestamp, timestamp + 5_000)).toBe("Just now");
    expect(formatRelativeTime(timestamp, timestamp + 30_000)).toBe("30s ago");
    expect(formatRelativeTime(timestamp, timestamp + 5 * 60_000)).toBe("5m ago");
    expect(formatRelativeTime(timestamp, timestamp + 2 * 3_600_000)).toBe("2h ago");
    expect(formatRelativeTime(timestamp, timestamp + 3 * 86_400_000)).toBe("3d ago");
  });

  it("clamps future timestamps to Just now", () => {
    expect(formatRelativeTime(timestamp + 60_000, timestamp)).toBe("Just now");
  });
});
