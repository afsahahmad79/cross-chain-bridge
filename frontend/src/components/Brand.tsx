import type { ChainKey } from "../types";

export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className="brand-mark"
    >
      <defs>
        <linearGradient id="arcway-brand-gradient" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#5EEAD4" />
          <stop offset="0.52" stopColor="#60A5FA" />
          <stop offset="1" stopColor="#A78BFA" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill="url(#arcway-brand-gradient)" />
      <path
        d="M11 16.5H27M27 16.5L23.2 12.7M27 16.5L23.2 20.3"
        stroke="#07111F"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M29 24.5H13M13 24.5L16.8 20.7M13 24.5L16.8 28.3"
        stroke="#07111F"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ChainOrb({
  chainKey,
  size = "md",
}: {
  chainKey: ChainKey;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <span
      className={`chain-orb chain-orb--${chainKey.toLowerCase()} chain-orb--${size}`}
      aria-hidden="true"
    >
      {chainKey === "A" ? (
        <svg viewBox="0 0 16 16" fill="none">
          <path d="M8 2.2L11.8 8L8 10.2L4.2 8L8 2.2Z" fill="white" fillOpacity="0.95" />
          <path d="M8 11.2L11.5 9.1L8 13.8L4.5 9.1L8 11.2Z" fill="white" fillOpacity="0.72" />
        </svg>
      ) : (
        <svg viewBox="0 0 16 16" fill="none">
          <circle cx="8" cy="8" r="4.6" fill="white" fillOpacity="0.95" />
          <path d="M5.4 8H13.2" stroke="white" strokeOpacity="0.46" strokeWidth="1.5" />
        </svg>
      )}
    </span>
  );
}

export function TokenMark({
  symbol,
  chainKey,
  size = "md",
}: {
  symbol: string;
  chainKey: ChainKey;
  size?: "sm" | "md";
}) {
  const letter = (symbol.trim().charAt(0) || "T").toUpperCase();
  const isWrapped = symbol.trim().toLowerCase().startsWith("w");
  return (
    <span
      className={`token-mark token-mark--${chainKey.toLowerCase()} token-mark--${size} ${
        isWrapped ? "token-mark--wrapped" : ""
      }`}
      aria-hidden="true"
    >
      {letter}
    </span>
  );
}
