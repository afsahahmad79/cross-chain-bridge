import { useEffect, useState } from "react";
import {
  ArrowRight,
  CircleCheck,
  ExternalLink,
  History,
  LoaderCircle,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { CHAINS } from "../config/chains";
import { explorerTxUrl } from "../lib/bridge";
import { formatRelativeTime, formatTokenAmount } from "../lib/format";
import type { BridgeTransfer } from "../types";
import { ChainOrb } from "./Brand";

interface ActivityPanelProps {
  transfers: BridgeTransfer[];
  checking: boolean;
  onRefresh: () => void;
  onClear: () => void;
}

function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(interval);
  }, [intervalMs]);

  return now;
}

export function ActivityPanel({ transfers, checking, onRefresh, onClear }: ActivityPanelProps) {
  const now = useNow();
  const pendingCount = transfers.filter((transfer) => transfer.status === "pending").length;
  const completedCount = transfers.length - pendingCount;

  return (
    <section className="activity-card" id="activity" aria-labelledby="activity-title">
      <header className="activity-head">
        <div>
          <p className="section-kicker">History</p>
          <h2 id="activity-title">Bridge activity</h2>
          <p className="activity-subtitle">
            {transfers.length === 0
              ? "Your transfers will appear here and update as the relayer finalizes them."
              : `${completedCount} completed · ${pendingCount} awaiting relayer · stored locally in this browser`}
          </p>
        </div>

        <div className="activity-actions">
          <button
            type="button"
            className="ghost-button"
            onClick={onRefresh}
            disabled={checking || pendingCount === 0}
            title={pendingCount === 0 ? "No pending transfers to check" : "Check destination chains now"}
          >
            <RefreshCw size={14} className={checking ? "spin" : undefined} aria-hidden="true" />
            {checking ? "Checking…" : "Refresh status"}
          </button>
          <button
            type="button"
            className="ghost-button ghost-button--danger"
            onClick={onClear}
            disabled={transfers.length === 0}
          >
            <Trash2 size={14} aria-hidden="true" />
            Clear
          </button>
        </div>
      </header>

      {transfers.length === 0 ? (
        <div className="activity-empty">
          <div className="activity-empty__icon" aria-hidden="true">
            <History size={24} />
          </div>
          <h3>No bridge transfers yet</h3>
          <p>
            Start a transfer above. Once your source transaction confirms, Arcway tracks the
            relayer until the destination bridge finalizes it.
          </p>
        </div>
      ) : (
        <div className="activity-table" role="table" aria-label="Bridge transfer history">
          <div className="activity-table__head" role="row">
            <span role="columnheader">Route</span>
            <span role="columnheader">Amount</span>
            <span role="columnheader">Status</span>
            <span role="columnheader">Source transaction</span>
          </div>

          <div className="activity-rows" role="rowgroup">
            {transfers.map((transfer) => {
              const isLock = transfer.direction === "A_TO_B";
              const sourceKey = isLock ? "A" : "B";
              const destKey = isLock ? "B" : "A";
              const sourceChain = CHAINS[sourceKey];
              const destChain = CHAINS[destKey];
              const completed = transfer.status === "completed";
              const slow = !completed && now - transfer.timestamp > 10 * 60 * 1000;
              const amount = formatTokenAmount(BigInt(transfer.amount), transfer.decimals, 4);

              return (
                <div className="activity-row" role="row" key={transfer.id}>
                  <div className="activity-route" role="cell">
                    <div className="activity-marks" aria-hidden="true">
                      <ChainOrb chainKey={sourceKey} size="sm" />
                      <span className="activity-marks__arrow">
                        <ArrowRight size={12} />
                      </span>
                      <ChainOrb chainKey={destKey} size="sm" />
                    </div>
                    <div className="activity-route__text">
                      <span className="activity-route__title">
                        {sourceChain.name}
                        <ArrowRight size={13} aria-hidden="true" />
                        {destChain.name}
                      </span>
                      <span className="activity-route__meta">
                        {formatRelativeTime(transfer.timestamp, now)} · Nonce #{transfer.nonce}
                      </span>
                    </div>
                  </div>

                  <div className="activity-amount" role="cell">
                    <span className="activity-amount__main">
                      {amount} {transfer.sourceSymbol}
                    </span>
                    <span className="activity-amount__sub">
                      → {amount} {transfer.destSymbol}
                    </span>
                  </div>

                  <div className="activity-status" role="cell">
                    {completed ? (
                      <span className="status-badge status-badge--success">
                        <CircleCheck size={14} aria-hidden="true" />
                        Completed
                      </span>
                    ) : (
                      <span className={`status-badge status-badge--pending ${slow ? "is-slow" : ""}`}>
                        <LoaderCircle size={14} className="spin" aria-hidden="true" />
                        Pending relayer
                      </span>
                    )}
                    <span className="activity-status__note">
                      {completed
                        ? `Finalized on ${destChain.shortName}`
                        : slow
                          ? "Taking longer than usual — check the relayer"
                          : `Waiting on ${destChain.shortName}`}
                    </span>
                  </div>

                  <div className="activity-links" role="cell">
                    <a
                      className="activity-link"
                      href={explorerTxUrl(sourceKey, transfer.sourceTxHash)}
                      target="_blank"
                      rel="noreferrer noopener"
                    >
                      View tx
                      <ExternalLink size={13} aria-hidden="true" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
