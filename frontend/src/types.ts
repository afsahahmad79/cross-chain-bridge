export type ChainKey = "A" | "B";

export type BridgeDirection = "A_TO_B" | "B_TO_A";

export type ChainHealth = "loading" | "online" | "offline" | "unconfigured";

export interface TokenMetadata {
  name: string;
  symbol: string;
  decimals: number;
  isFallback: boolean;
}

export interface ChainSnapshot {
  health: ChainHealth;
  token: TokenMetadata;
  balance: bigint | null;
  allowance: bigint | null;
}

export interface BridgeSnapshot {
  chainA: ChainSnapshot;
  chainB: ChainSnapshot;
  initialized: boolean;
}

export type TransferStatus = "pending" | "completed";

export interface BridgeTransfer {
  id: string;
  direction: BridgeDirection;
  nonce: string;
  amount: string;
  decimals: number;
  sourceSymbol: string;
  destSymbol: string;
  sender: string;
  recipient: string;
  sourceTxHash: string;
  sourceChainId: number;
  destChainId: number;
  sourceBridgeAddress: string;
  destBridgeAddress: string;
  timestamp: number;
  status: TransferStatus;
  completedAt?: number;
}

export type ToastKind = "success" | "error" | "info";

export interface ToastMessage {
  id: number;
  kind: ToastKind;
  title: string;
  message?: string;
  href?: string;
  linkLabel?: string;
}
