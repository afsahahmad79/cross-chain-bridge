import { Contract, Interface, type JsonRpcProvider } from "ethers";
import { CHAINS, isConfiguredAddress } from "../config/chains";
import type { BridgeDirection, BridgeTransfer, ChainKey, TokenMetadata } from "../types";
import { getReadProvider } from "./providers";

export const ERC20_ABI = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function balanceOf(address account) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
];

export const LOCK_BRIDGE_ABI = [
  "function lock(address recipient, uint256 amount, uint256 targetChainId)",
  "function unlock(address recipient, uint256 amount, uint256 sourceNonce)",
  "function processedNonces(uint256 nonce) view returns (bool)",
  "function nonce() view returns (uint256)",
  "function relayer() view returns (address)",
  "event Locked(address indexed sender, address indexed recipient, uint256 amount, uint256 indexed nonce, uint256 targetChainId)",
  "event Unlocked(address indexed recipient, uint256 amount, uint256 indexed sourceNonce)",
];

export const MINT_BRIDGE_ABI = [
  "function burn(address recipient, uint256 amount, uint256 targetChainId)",
  "function mint(address recipient, uint256 amount, uint256 sourceNonce)",
  "function processedNonces(uint256 nonce) view returns (bool)",
  "function nonce() view returns (uint256)",
  "function relayer() view returns (address)",
  "event Minted(address indexed recipient, uint256 amount, uint256 indexed sourceNonce)",
  "event Burned(address indexed sender, address indexed recipient, uint256 amount, uint256 indexed nonce, uint256 targetChainId)",
];

export const LOCK_BRIDGE_INTERFACE = new Interface(LOCK_BRIDGE_ABI);
export const MINT_BRIDGE_INTERFACE = new Interface(MINT_BRIDGE_ABI);

export interface RawLog {
  address: string;
  topics: readonly string[];
  data: string;
}

/**
 * Reads the source-side nonce from a Locked (A→B) or Burned (B→A) receipt log.
 * Returns null when the expected event is missing so callers never guess a nonce.
 */
export function parseBridgeNonce(
  receipt: { logs: readonly RawLog[] },
  direction: BridgeDirection,
  bridgeAddress: string,
): bigint | null {
  const iface = direction === "A_TO_B" ? LOCK_BRIDGE_INTERFACE : MINT_BRIDGE_INTERFACE;
  const eventName = direction === "A_TO_B" ? "Locked" : "Burned";
  const expectedAddress = bridgeAddress.toLowerCase();

  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== expectedAddress) continue;
    try {
      const parsed = iface.parseLog({ topics: [...log.topics], data: log.data });
      if (parsed && parsed.name === eventName) {
        return parsed.args.nonce as bigint;
      }
    } catch {
      // Log belongs to another contract or event shape; keep looking.
    }
  }

  return null;
}

/**
 * Reads token metadata while tolerating partially implemented or broken tokens.
 * Falls back field-by-field and flags the result if anything could not be read.
 */
export async function readTokenMetadata(
  provider: JsonRpcProvider,
  tokenAddress: string,
  fallback: Omit<TokenMetadata, "isFallback">,
): Promise<TokenMetadata> {
  const token = new Contract(tokenAddress, ERC20_ABI, provider);
  const [nameResult, symbolResult, decimalsResult] = await Promise.allSettled([
    token.name() as Promise<string>,
    token.symbol() as Promise<string>,
    token.decimals() as Promise<bigint>,
  ]);

  const name =
    nameResult.status === "fulfilled" && String(nameResult.value).trim()
      ? String(nameResult.value)
      : fallback.name;
  const symbol =
    symbolResult.status === "fulfilled" && String(symbolResult.value).trim()
      ? String(symbolResult.value)
      : fallback.symbol;

  let decimals = fallback.decimals;
  if (decimalsResult.status === "fulfilled") {
    const parsedDecimals = Number(decimalsResult.value);
    if (Number.isInteger(parsedDecimals) && parsedDecimals >= 0 && parsedDecimals <= 36) {
      decimals = parsedDecimals;
    }
  }

  return {
    name,
    symbol,
    decimals,
    isFallback:
      nameResult.status === "rejected" ||
      symbolResult.status === "rejected" ||
      decimalsResult.status === "rejected",
  };
}

/**
 * Checks the destination bridge's processedNonces mapping for a transfer.
 * Polling this view is how the dApp knows the relayer finalized the other side.
 */
export async function isTransferFinalized(transfer: BridgeTransfer): Promise<boolean> {
  const nonce = BigInt(transfer.nonce);

  if (transfer.direction === "A_TO_B") {
    const destination = CHAINS.B;
    if (!isConfiguredAddress(destination.bridgeAddress)) return false;
    const bridge = new Contract(
      destination.bridgeAddress,
      MINT_BRIDGE_ABI,
      getReadProvider("B"),
    );
    return Boolean(await bridge.processedNonces(nonce));
  }

  const destination = CHAINS.A;
  if (!isConfiguredAddress(destination.bridgeAddress)) return false;
  const bridge = new Contract(
    destination.bridgeAddress,
    LOCK_BRIDGE_ABI,
    getReadProvider("A"),
  );
  return Boolean(await bridge.processedNonces(nonce));
}

export function explorerTxUrl(chainKey: ChainKey, txHash: string): string {
  return `${CHAINS[chainKey].explorerUrl}/tx/${txHash}`;
}

export function explorerAddressUrl(chainKey: ChainKey, address: string): string {
  return `${CHAINS[chainKey].explorerUrl}/address/${address}`;
}
