import { useEffect, useRef, useState } from "react";
import { Contract } from "ethers";
import { CHAINS, isChainReady, isConfiguredAddress } from "../config/chains";
import { ERC20_ABI, readTokenMetadata } from "../lib/bridge";
import { getReadProvider } from "../lib/providers";
import type { BridgeSnapshot, ChainHealth, ChainKey, ChainSnapshot, TokenMetadata } from "../types";

function fallbackToken(key: ChainKey): TokenMetadata {
  const fallback = CHAINS[key].fallbackToken;
  return { ...fallback, isFallback: true };
}

function initialChain(key: ChainKey): ChainSnapshot {
  return {
    health: "loading",
    token: fallbackToken(key),
    balance: null,
    allowance: null,
  };
}

function makeInitialSnapshot(): BridgeSnapshot {
  return {
    chainA: initialChain("A"),
    chainB: initialChain("B"),
    initialized: false,
  };
}

async function loadChainSnapshot(
  key: ChainKey,
  account: string | null,
  cancelled: () => boolean,
): Promise<ChainSnapshot> {
  const chain = CHAINS[key];
  const fallback = fallbackToken(key);
  const ready = isChainReady(chain);
  const provider = getReadProvider(key);

  let health: ChainHealth;
  try {
    await provider.getBlockNumber();
    health = ready ? "online" : "unconfigured";
  } catch {
    return { health: "offline", token: fallback, balance: null, allowance: null };
  }

  if (cancelled()) {
    return { health, token: fallback, balance: null, allowance: null };
  }

  let token = fallback;
  if (health === "online") {
    try {
      token = await readTokenMetadata(provider, chain.tokenAddress, fallback);
    } catch {
      token = fallback;
    }
  }

  if (cancelled()) {
    return { health, token, balance: null, allowance: null };
  }

  let balance: bigint | null = null;
  let allowance: bigint | null = null;

  if (health === "online" && account && isConfiguredAddress(chain.tokenAddress)) {
    try {
      const tokenContract = new Contract(chain.tokenAddress, ERC20_ABI, provider);
      balance = (await tokenContract.balanceOf(account)) as bigint;

      if (key === "A" && isConfiguredAddress(chain.bridgeAddress)) {
        allowance = (await tokenContract.allowance(account, chain.bridgeAddress)) as bigint;
      }
    } catch {
      // Leave balances unknown rather than inventing values when an RPC call fails.
    }
  }

  return { health, token, balance, allowance };
}

/**
 * Reads live token metadata, balances, and the Chain A allowance over public
 * RPC. Re-runs when the account changes or the caller bumps refreshTick after a
 * transaction or relayer completion.
 */
export function useBridgeSnapshot(account: string | null, refreshTick: number): BridgeSnapshot {
  const [snapshot, setSnapshot] = useState<BridgeSnapshot>(makeInitialSnapshot);
  const previousAccount = useRef<string | null>(account);

  useEffect(() => {
    if (previousAccount.current !== account) {
      previousAccount.current = account;
      setSnapshot((previous) => ({
        ...previous,
        chainA: { ...previous.chainA, balance: null, allowance: null },
        chainB: { ...previous.chainB, balance: null, allowance: null },
      }));
    }

    let isCancelled = false;
    const cancelled = () => isCancelled;

    async function load() {
      const [chainA, chainB] = await Promise.all([
        loadChainSnapshot("A", account, cancelled),
        loadChainSnapshot("B", account, cancelled),
      ]);

      if (isCancelled) return;
      setSnapshot({ chainA, chainB, initialized: true });
    }

    void load();

    return () => {
      isCancelled = true;
    };
  }, [account, refreshTick]);

  return snapshot;
}
