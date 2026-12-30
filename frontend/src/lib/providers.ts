import { JsonRpcProvider } from "ethers";
import { CHAINS } from "../config/chains";
import type { ChainKey } from "../types";

const providers: Partial<Record<ChainKey, JsonRpcProvider>> = {};

/**
 * Read-only JSON-RPC provider. Uses a static network so the dApp can render
 * balances and token metadata without asking the wallet to switch networks.
 */
export function getReadProvider(key: ChainKey): JsonRpcProvider {
  const existing = providers[key];
  if (existing) return existing;

  const chain = CHAINS[key];
  const provider = new JsonRpcProvider(chain.rpcUrl, chain.chainId, {
    staticNetwork: true,
    cacheTimeout: -1,
  });
  providers[key] = provider;
  return provider;
}
