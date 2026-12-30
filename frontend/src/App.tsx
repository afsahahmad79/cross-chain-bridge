import { useCallback, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Coins,
  LockKeyhole,
  Percent,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { ActivityPanel } from "./components/ActivityPanel";
import { BrandMark, ChainOrb } from "./components/Brand";
import { BridgeCard } from "./components/BridgeCard";
import { Header } from "./components/Header";
import { Toasts } from "./components/Toasts";
import {
  CHAIN_LIST,
  CHAINS,
  isBridgeConfigured,
  type ChainConfig,
} from "./config/chains";
import { useBridgeSnapshot } from "./hooks/useBridgeSnapshot";
import { useTransfers } from "./hooks/useTransfers";
import { useWallet } from "./hooks/useWallet";
import { explorerTxUrl } from "./lib/bridge";
import { formatTokenAmount } from "./lib/format";
import type { BridgeTransfer, ChainHealth, ChainKey, ToastMessage } from "./types";

const BRIDGE_CONFIGURED = isBridgeConfigured();

const HOW_IT_WORKS = [
  {
    number: "01",
    title: "Lock or burn",
    text: "Send tokens into the source bridge contract.",
    Icon: LockKeyhole,
  },
  {
    number: "02",
    title: "Relayer finalizes",
    text: "The bridge relayer verifies the source event.",
    Icon: RefreshCw,
  },
  {
    number: "03",
    title: "Mint or unlock",
    text: "Wrapped tokens arrive, or originals are released.",
    Icon: Coins,
  },
];

const HEALTH_LABELS: Record<ChainHealth, string> = {
  loading: "Checking RPC",
  online: "Operational",
  offline: "RPC unreachable",
  unconfigured: "Contracts not set",
};

const HEALTH_TITLES: Record<ChainHealth, string> = {
  loading: "Checking the RPC endpoint and contract configuration…",
  online: "RPC reachable and bridge contracts configured",
  offline: "The RPC endpoint did not respond. Check your connection or RPC URL.",
  unconfigured: "Bridge or token address is missing from the frontend environment.",
};

export default function App() {
  const wallet = useWallet();
  const [refreshTick, setRefreshTick] = useState(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastIdRef = useRef(0);

  const refreshBridgeState = useCallback(() => {
    setRefreshTick((tick) => tick + 1);
  }, []);

  const snapshot = useBridgeSnapshot(wallet.account, refreshTick);
  const { transfers, checking, addTransfer, clearTransfers, refreshPending } =
    useTransfers(refreshBridgeState);

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, "id">) => {
      const id = ++toastIdRef.current;
      setToasts((current) => [...current.slice(-2), { ...toast, id }]);
      window.setTimeout(() => dismissToast(id), 7500);
    },
    [dismissToast],
  );

  const handleWalletError = useCallback(
    (message: string) => {
      pushToast({ kind: "error", title: "Wallet error", message });
    },
    [pushToast],
  );

  const handleTransferCreated = useCallback(
    (transfer: BridgeTransfer) => {
      addTransfer(transfer);
      refreshBridgeState();

      const isLock = transfer.direction === "A_TO_B";
      const sourceChain = isLock ? CHAINS.A : CHAINS.B;
      const destChain = isLock ? CHAINS.B : CHAINS.A;
      const formatted = formatTokenAmount(BigInt(transfer.amount), transfer.decimals, 4);
      const action = isLock ? "locked" : "burned";
      const destinationAction = isLock ? "mint" : "unlock";

      pushToast({
        kind: "success",
        title: isLock ? "Tokens locked — bridge in progress" : "Wrapped tokens burned — bridge in progress",
        message: `${formatted} ${transfer.sourceSymbol} ${action} on ${sourceChain.name}. The relayer will ${destinationAction} ${formatted} ${transfer.destSymbol} on ${destChain.name}.`,
        href: explorerTxUrl(isLock ? "A" : "B", transfer.sourceTxHash),
        linkLabel: "View source transaction",
      });
    },
    [addTransfer, pushToast, refreshBridgeState],
  );

  const handleRefreshActivity = useCallback(() => {
    void refreshPending(true);
  }, [refreshPending]);

  const handleClearActivity = useCallback(() => {
    if (transfers.length === 0) return;
    const confirmed = window.confirm(
      "Clear your local bridge activity? On-chain transactions are not affected.",
    );
    if (confirmed) clearTransfers();
  }, [clearTransfers, transfers.length]);

  function renderNetworkChip(key: ChainKey): ReactNode {
    const chain = CHAINS[key];
    const health = key === "A" ? snapshot.chainA.health : snapshot.chainB.health;
    return (
      <div className="network-chip" title={HEALTH_TITLES[health]}>
        <span className={`status-dot status-dot--${health}`} aria-hidden="true" />
        <div className="network-chip__text">
          <strong>{chain.shortName}</strong>
          <span>
            {chain.role} side · {HEALTH_LABELS[health]}
          </span>
        </div>
      </div>
    );
  }

  const sourceSymbol = snapshot.chainA.token.symbol;
  const wrappedSymbol = snapshot.chainB.token.symbol;

  return (
    <div className="app" id="top">
      <div className="background" aria-hidden="true">
        <div className="background__grid" />
        <div className="background__glow background__glow--one" />
        <div className="background__glow background__glow--two" />
        <div className="background__glow background__glow--three" />
        <div className="background__vignette" />
      </div>

      <Header
        account={wallet.account}
        chainId={wallet.chainId}
        connecting={wallet.connecting}
        onConnect={wallet.connect}
        onDisconnect={wallet.disconnect}
        onError={handleWalletError}
      />

      <main className="page">
        {!BRIDGE_CONFIGURED && (
          <div className="config-banner" role="status">
            <span className="config-banner__icon" aria-hidden="true">
              <Settings2 size={18} />
            </span>
            <div className="config-banner__text">
              <strong>Bridge contracts aren&apos;t connected yet.</strong>
              <span>
                Add your deployed addresses to <code>frontend/.env</code> (start from{" "}
                <code>frontend/.env.example</code>) to enable live transfers. The README walks
                through deployment in a few commands.
              </span>
            </div>
          </div>
        )}

        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow">
              <span className="eyebrow__dot" aria-hidden="true" />
              Cross-chain liquidity, simplified
            </div>

            <h1>
              Move your tokens <span className="gradient-text">beyond one chain.</span>
            </h1>

            <p className="hero-lead">
              Bridge {sourceSymbol} between {CHAINS.A.name} and {CHAINS.B.name} through a
              collateralized lock-and-mint route. Lock on one side, receive wrapped{" "}
              {wrappedSymbol} on the other — and reverse it anytime.
            </p>

            <ul className="feature-pills" aria-label="Bridge highlights">
              <li className="feature-pill">
                <ShieldCheck size={15} aria-hidden="true" />
                1:1 collateralized
              </li>
              <li className="feature-pill">
                <Zap size={15} aria-hidden="true" />
                Relayer-finalized
              </li>
              <li className="feature-pill">
                <Percent size={15} aria-hidden="true" />
                0% protocol fee
              </li>
            </ul>

            <div className="route-card">
              <div className="route-card__head">
                <span className="route-card__title">How the route works</span>
                <span className="route-card__tag">Lock · Mint · Burn</span>
              </div>
              <ol className="route-steps">
                {HOW_IT_WORKS.map(({ number, title, text, Icon }) => (
                  <li className="route-step" key={number}>
                    <div className="route-step__top">
                      <span className="route-step__icon" aria-hidden="true">
                        <Icon size={15} />
                      </span>
                      <span className="route-step__number">{number}</span>
                    </div>
                    <strong>{title}</strong>
                    <p>{text}</p>
                  </li>
                ))}
              </ol>
            </div>

            <div className="network-strip" aria-label="Network status">
              {renderNetworkChip("A")}
              <span className="network-strip__link" aria-hidden="true">
                <ArrowLeftRight size={14} />
              </span>
              {renderNetworkChip("B")}
            </div>
          </div>

          <div className="hero-widget">
            <BridgeCard
              account={wallet.account}
              chainId={wallet.chainId}
              snapshot={snapshot}
              onConnect={wallet.connect}
              onSwitchChain={wallet.switchChain}
              onTransferCreated={handleTransferCreated}
            />
          </div>
        </section>

        <ActivityPanel
          transfers={transfers}
          checking={checking}
          onRefresh={handleRefreshActivity}
          onClear={handleClearActivity}
        />
      </main>

      <footer className="site-footer">
        <div className="site-footer__inner">
          <div className="site-footer__brand">
            <BrandMark size={24} />
            <span>Arcway</span>
          </div>
          <p className="site-footer__note">
            Reference lock-and-mint bridge dApp. Demo software — use testnets only and never
            bridge real funds.
          </p>
          <div className="site-footer__links">
            {CHAIN_LIST.map((chain: ChainConfig) => (
              <a
                key={chain.key}
                href={chain.explorerUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="site-footer__link"
              >
                <ChainOrb chainKey={chain.key} size="sm" />
                {chain.shortName} explorer
              </a>
            ))}
          </div>
        </div>
      </footer>

      <Toasts toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
