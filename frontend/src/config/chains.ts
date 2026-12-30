import { getAddress, isAddress, ZeroAddress } from "ethers";
import type { ChainKey } from "../types";

export interface NativeCurrency {
  name: string;
  symbol: string;
  decimals: number;
}

export interface ChainConfig {
  key: ChainKey;
  chainId: number;
  name: string;
  shortName: string;
  rpcUrl: string;
  explorerUrl: string;
  nativeCurrency: NativeCurrency;
  bridgeAddress: string;
  tokenAddress: string;
  role: "Lock" | "Mint";
  fallbackToken: {
    name: string;
    symbol: string;
    decimals: number;
  };
}

const env = import.meta.env;

export function isConfiguredAddress(value: string): boolean {
  if (!value || !isAddress(value)) return false;
  try {
    return getAddress(value) !== ZeroAddress;
  } catch {
    return false;
  }
}

function readChainId(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function readText(raw: string | undefined, fallback: string): string {
  const value = raw?.trim();
  return value ? value : fallback;
}

function readUrl(raw: string | undefined, fallback: string): string {
  const value = raw?.trim();
  if (!value) return fallback;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return value.replace(/\/+$/, "");
    }
  } catch {
    // Fall through to the known-good default.
  }
  return fallback;
}

function readAddress(raw: string | undefined): string {
  const value = raw?.trim() ?? "";
  return isConfiguredAddress(value) ? value : "";
}

const chainAId = readChainId(env.VITE_CHAIN_A_CHAIN_ID, 11155111);
const chainBId = readChainId(env.VITE_CHAIN_B_CHAIN_ID, 84532);
const chainAName = readText(env.VITE_CHAIN_A_NAME, "Ethereum Sepolia");
const chainBName = readText(env.VITE_CHAIN_B_NAME, "Base Sepolia");
const chainAShortName = readText(env.VITE_CHAIN_A_SHORT_NAME, "Sepolia");
const chainBShortName = readText(env.VITE_CHAIN_B_SHORT_NAME, "Base Sepolia");
const chainANativeSymbol = readText(env.VITE_CHAIN_A_NATIVE_SYMBOL, "ETH");
const chainBNativeSymbol = readText(env.VITE_CHAIN_B_NATIVE_SYMBOL, "ETH");

const chainA: ChainConfig = {
  key: "A",
  chainId: chainAId,
  name: chainAName,
  shortName: chainAShortName,
  rpcUrl: readUrl(env.VITE_CHAIN_A_RPC_URL, "https://ethereum-sepolia-rpc.publicnode.com"),
  explorerUrl: readUrl(env.VITE_CHAIN_A_EXPLORER_URL, "https://sepolia.etherscan.io"),
  nativeCurrency: {
    name: `${chainAShortName} Ether`,
    symbol: chainANativeSymbol,
    decimals: 18,
  },
  bridgeAddress: readAddress(env.VITE_CHAIN_A_LOCK_BRIDGE_ADDRESS),
  tokenAddress: readAddress(env.VITE_CHAIN_A_TOKEN_ADDRESS),
  role: "Lock",
  fallbackToken: {
    name: "Demo Token",
    symbol: "DTKN",
    decimals: 18,
  },
};

const chainB: ChainConfig = {
  key: "B",
  chainId: chainBId,
  name: chainBName,
  shortName: chainBShortName,
  rpcUrl: readUrl(env.VITE_CHAIN_B_RPC_URL, "https://sepolia.base.org"),
  explorerUrl: readUrl(env.VITE_CHAIN_B_EXPLORER_URL, "https://sepolia.basescan.org"),
  nativeCurrency: {
    name: `${chainBShortName} Ether`,
    symbol: chainBNativeSymbol,
    decimals: 18,
  },
  bridgeAddress: readAddress(env.VITE_CHAIN_B_MINT_BRIDGE_ADDRESS),
  tokenAddress: readAddress(env.VITE_CHAIN_B_WRAPPED_TOKEN_ADDRESS),
  role: "Mint",
  fallbackToken: {
    name: "Wrapped Demo Token",
    symbol: "wDTKN",
    decimals: 18,
  },
};

export const CHAINS: Record<ChainKey, ChainConfig> = {
  A: chainA,
  B: chainB,
};

export const CHAIN_LIST: ChainConfig[] = [chainA, chainB];

export function getChain(key: ChainKey): ChainConfig {
  return CHAINS[key];
}

export function getChainById(chainId: number | null | undefined): ChainConfig | null {
  if (chainId === null || chainId === undefined) return null;
  return CHAIN_LIST.find((chain) => chain.chainId === chainId) ?? null;
}

export function isChainReady(chain: ChainConfig): boolean {
  return isConfiguredAddress(chain.bridgeAddress) && isConfiguredAddress(chain.tokenAddress);
}

export function isBridgeConfigured(): boolean {
  return isChainReady(chainA) && isChainReady(chainB);
}
