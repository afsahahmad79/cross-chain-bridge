import { useCallback, useEffect, useState } from "react";
import type { ChainConfig } from "../config/chains";
import { getInjectedProvider } from "../lib/wallet";

function parseChainId(value: unknown): number | null {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) return value;
  if (typeof value === "string") {
    const parsed = value.startsWith("0x") ? Number.parseInt(value, 16) : Number(value);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

async function readChainIdFromWallet(): Promise<number | null> {
  const provider = getInjectedProvider();
  if (!provider) return null;
  try {
    return parseChainId(await provider.request({ method: "eth_chainId" }));
  } catch {
    return null;
  }
}

function toWalletChainParams(chain: ChainConfig) {
  return {
    chainId: `0x${chain.chainId.toString(16)}`,
    chainName: chain.name,
    nativeCurrency: chain.nativeCurrency,
    rpcUrls: [chain.rpcUrl],
    blockExplorerUrls: chain.explorerUrl ? [chain.explorerUrl] : [],
  };
}

export interface UseWalletResult {
  account: string | null;
  chainId: number | null;
  connecting: boolean;
  hasProvider: boolean;
  connect: () => Promise<void>;
  switchChain: (chain: ChainConfig) => Promise<void>;
  disconnect: () => void;
}

export function useWallet(): UseWalletResult {
  const [account, setAccount] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [connecting, setConnecting] = useState(false);
  const hasProvider = typeof window !== "undefined" && Boolean(getInjectedProvider());

  useEffect(() => {
    const provider = getInjectedProvider();
    if (!provider) return;

    let cancelled = false;

    async function restoreSession() {
      try {
        const accounts = (await provider!.request({ method: "eth_accounts" })) as unknown;
        const list = Array.isArray(accounts)
          ? accounts.filter((item): item is string => typeof item === "string")
          : [];
        if (!cancelled && list.length > 0) {
          setAccount(list[0]);
          const currentChainId = await readChainIdFromWallet();
          if (!cancelled) setChainId(currentChainId);
        }
      } catch {
        // Wallets can reject silent account access; the user can still connect manually.
      }
    }

    const handleAccountsChanged = (...args: unknown[]) => {
      const accounts = args[0];
      const list = Array.isArray(accounts)
        ? accounts.filter((item): item is string => typeof item === "string")
        : [];

      if (list.length === 0) {
        setAccount(null);
        return;
      }

      setAccount(list[0]);
      void readChainIdFromWallet().then((nextChainId) => {
        if (nextChainId !== null) setChainId(nextChainId);
      });
    };

    const handleChainChanged = (...args: unknown[]) => {
      const nextChainId = parseChainId(args[0]);
      if (nextChainId !== null) setChainId(nextChainId);
    };

    const handleFocus = () => {
      void readChainIdFromWallet().then((nextChainId) => {
        if (nextChainId !== null) setChainId(nextChainId);
      });
    };

    void restoreSession();
    provider.on("accountsChanged", handleAccountsChanged);
    provider.on("chainChanged", handleChainChanged);
    window.addEventListener("focus", handleFocus);

    return () => {
      cancelled = true;
      provider.removeListener("accountsChanged", handleAccountsChanged);
      provider.removeListener("chainChanged", handleChainChanged);
      window.removeEventListener("focus", handleFocus);
    };
  }, []);

  const connect = useCallback(async () => {
    const provider = getInjectedProvider();
    if (!provider) {
      throw new Error(
        "No EVM wallet detected. Install MetaMask or another injected wallet to continue.",
      );
    }

    setConnecting(true);
    try {
      const accounts = (await provider.request({ method: "eth_requestAccounts" })) as unknown;
      const list = Array.isArray(accounts)
        ? accounts.filter((item): item is string => typeof item === "string")
        : [];
      if (list.length === 0) {
        throw new Error("No account was returned by your wallet.");
      }

      setAccount(list[0]);
      setChainId(await readChainIdFromWallet());
    } finally {
      setConnecting(false);
    }
  }, []);

  const switchChain = useCallback(async (chain: ChainConfig) => {
    const provider = getInjectedProvider();
    if (!provider) {
      throw new Error(
        "No EVM wallet detected. Install MetaMask or another injected wallet to continue.",
      );
    }

    const hexChainId = `0x${chain.chainId.toString(16)}`;

    try {
      await provider.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: hexChainId }],
      });
    } catch (error) {
      const code = (error as { code?: number | string } | null)?.code;
      if (code === 4902) {
        await provider.request({
          method: "wallet_addEthereumChain",
          params: [toWalletChainParams(chain)],
        });
        const afterAdd = await readChainIdFromWallet();
        if (afterAdd !== chain.chainId) {
          await provider.request({
            method: "wallet_switchEthereumChain",
            params: [{ chainId: hexChainId }],
          });
        }
      } else if (code === 4001) {
        throw error;
      } else {
        // Some wallets return a non-standard code when the chain is unknown.
        // Try adding it, and rethrow the original error if that also fails.
        try {
          await provider.request({
            method: "wallet_addEthereumChain",
            params: [toWalletChainParams(chain)],
          });
        } catch {
          throw error;
        }
      }
    }

    const currentChainId = await readChainIdFromWallet();
    setChainId(currentChainId);
    if (currentChainId !== chain.chainId) {
      throw new Error(`Switch to ${chain.name} in your wallet to continue.`);
    }
  }, []);

  const disconnect = useCallback(() => {
    // EIP-1193 has no standard disconnect method. Clearing local state is the
    // conventional dApp behavior; the wallet extension keeps its own permissions.
    setAccount(null);
  }, []);

  return {
    account,
    chainId,
    connecting,
    hasProvider,
    connect,
    switchChain,
    disconnect,
  };
}
