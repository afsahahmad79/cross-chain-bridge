import { useCallback, useEffect, useRef, useState } from "react";
import { CHAINS } from "../config/chains";
import { isTransferFinalized } from "../lib/bridge";
import type { BridgeTransfer } from "../types";

const STORAGE_KEY = "arcway.bridge.transfers.v1";
const MAX_TRANSFERS = 40;
const POLL_INTERVAL_MS = 8_000;

function sameAddress(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

function isStoredTransfer(value: unknown): value is BridgeTransfer {
  if (!value || typeof value !== "object") return false;
  const transfer = value as Record<string, unknown>;

  const isNumericString = (item: unknown): item is string =>
    typeof item === "string" && /^\d+$/.test(item);

  return (
    typeof transfer.id === "string" &&
    (transfer.direction === "A_TO_B" || transfer.direction === "B_TO_A") &&
    isNumericString(transfer.nonce) &&
    isNumericString(transfer.amount) &&
    typeof transfer.decimals === "number" &&
    Number.isInteger(transfer.decimals) &&
    transfer.decimals >= 0 &&
    transfer.decimals <= 36 &&
    typeof transfer.sourceSymbol === "string" &&
    typeof transfer.destSymbol === "string" &&
    typeof transfer.sender === "string" &&
    typeof transfer.recipient === "string" &&
    typeof transfer.sourceTxHash === "string" &&
    typeof transfer.sourceChainId === "number" &&
    typeof transfer.destChainId === "number" &&
    typeof transfer.sourceBridgeAddress === "string" &&
    typeof transfer.destBridgeAddress === "string" &&
    typeof transfer.timestamp === "number" &&
    (transfer.status === "pending" || transfer.status === "completed") &&
    (transfer.completedAt === undefined || typeof transfer.completedAt === "number")
  );
}

function matchesCurrentDeployment(transfer: BridgeTransfer): boolean {
  const sourceChain = transfer.direction === "A_TO_B" ? CHAINS.A : CHAINS.B;
  const destinationChain = transfer.direction === "A_TO_B" ? CHAINS.B : CHAINS.A;

  return (
    transfer.sourceChainId === sourceChain.chainId &&
    transfer.destChainId === destinationChain.chainId &&
    Boolean(sourceChain.bridgeAddress) &&
    Boolean(destinationChain.bridgeAddress) &&
    sameAddress(transfer.sourceBridgeAddress, sourceChain.bridgeAddress) &&
    sameAddress(transfer.destBridgeAddress, destinationChain.bridgeAddress)
  );
}

function loadTransfers(): BridgeTransfer[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isStoredTransfer)
      .filter(matchesCurrentDeployment)
      .slice(0, MAX_TRANSFERS);
  } catch {
    return [];
  }
}

export interface UseTransfersResult {
  transfers: BridgeTransfer[];
  checking: boolean;
  addTransfer: (transfer: BridgeTransfer) => void;
  clearTransfers: () => void;
  refreshPending: (manual?: boolean) => Promise<void>;
}

/**
 * Local transfer history with destination-chain finalization polling. A
 * transfer stays "pending" until the destination bridge reports its nonce as
 * processed, which is the exact moment the relayer has finished its job.
 */
export function useTransfers(onCompleted?: () => void): UseTransfersResult {
  const [transfers, setTransfers] = useState<BridgeTransfer[]>(loadTransfers);
  const [checking, setChecking] = useState(false);

  const transfersRef = useRef(transfers);
  const onCompletedRef = useRef(onCompleted);
  const inFlightRef = useRef(false);

  useEffect(() => {
    onCompletedRef.current = onCompleted;
  }, [onCompleted]);

  useEffect(() => {
    transfersRef.current = transfers;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(transfers));
    } catch {
      // Private browsing or a full storage quota should not break bridging.
    }
  }, [transfers]);

  const refreshPending = useCallback(async (manual = false) => {
    if (inFlightRef.current) return;

    const pending = transfersRef.current.filter((transfer) => transfer.status === "pending");
    if (manual) setChecking(true);

    if (pending.length === 0) {
      if (manual) setChecking(false);
      return;
    }

    inFlightRef.current = true;
    let completedAny = false;

    try {
      await Promise.all(
        pending.map(async (transfer) => {
          try {
            const finalized = await isTransferFinalized(transfer);
            if (!finalized) return;

            completedAny = true;
            setTransfers((previous) =>
              previous.map((item) =>
                item.id === transfer.id && item.status === "pending"
                  ? { ...item, status: "completed", completedAt: Date.now() }
                  : item,
              ),
            );
          } catch {
            // RPC hiccup: keep the transfer pending and retry on the next poll.
          }
        }),
      );
    } finally {
      inFlightRef.current = false;
      if (manual) setChecking(false);
      if (completedAny) onCompletedRef.current?.();
    }
  }, []);

  useEffect(() => {
    void refreshPending();

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshPending();
      }
    }, POLL_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void refreshPending();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [refreshPending]);

  const addTransfer = useCallback((transfer: BridgeTransfer) => {
    setTransfers((previous) => [
      transfer,
      ...previous.filter((item) => item.id !== transfer.id),
    ].slice(0, MAX_TRANSFERS));
  }, []);

  const clearTransfers = useCallback(() => {
    setTransfers([]);
  }, []);

  return { transfers, checking, addTransfer, clearTransfers, refreshPending };
}
