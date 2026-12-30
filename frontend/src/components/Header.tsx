import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Copy, LogOut, Wallet } from "lucide-react";
import { getChainById } from "../config/chains";
import { describeError } from "../lib/errors";
import { shortenAddress } from "../lib/format";
import { BrandMark } from "./Brand";

interface HeaderProps {
  account: string | null;
  chainId: number | null;
  connecting: boolean;
  onConnect: () => Promise<void>;
  onDisconnect: () => void;
  onError: (message: string) => void;
}

export function Header({
  account,
  chainId,
  connecting,
  onConnect,
  onDisconnect,
  onError,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<number | null>(null);

  const connectedChain = getChainById(chainId);
  const chainLabel = connectedChain ? connectedChain.name : chainId ? `Chain ${chainId}` : "Network unknown";

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  async function handleConnectClick() {
    try {
      await onConnect();
    } catch (error) {
      onError(describeError(error, "Could not connect your wallet."));
    }
  }

  async function copyAddress() {
    if (!account) return;
    try {
      await navigator.clipboard.writeText(account);
      setCopied(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onError("Could not copy the address. Select it manually instead.");
    }
  }

  function handleDisconnect() {
    setMenuOpen(false);
    setCopied(false);
    onDisconnect();
  }

  return (
    <header className="site-header">
      <div className="site-header__inner">
        <a className="brand" href="#top" aria-label="Arcway home">
          <BrandMark size={34} />
          <span className="brand__name">Arcway</span>
          <span className="brand__tag">Bridge</span>
        </a>

        <nav className="main-nav" aria-label="Primary navigation">
          <a className="main-nav__link main-nav__link--active" href="#bridge">
            Bridge
          </a>
          <a className="main-nav__link" href="#activity">
            Activity
          </a>
        </nav>

        <div className="wallet-area" ref={menuRef}>
          {account ? (
            <button
              type="button"
              className="wallet-button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
            >
              <span
                className={`status-dot status-dot--${connectedChain ? "online" : "unconfigured"}`}
                aria-hidden="true"
              />
              <span className="wallet-button__chain">{chainLabel}</span>
              <span className="wallet-button__address">{shortenAddress(account, 4)}</span>
              <ChevronDown size={15} aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              className="connect-button"
              onClick={handleConnectClick}
              disabled={connecting}
            >
              {connecting ? (
                <span className="spinner" aria-hidden="true" />
              ) : (
                <Wallet size={16} aria-hidden="true" />
              )}
              {connecting ? "Connecting…" : "Connect wallet"}
            </button>
          )}

          {account && menuOpen && (
            <div className="wallet-menu" role="menu">
              <div className="wallet-menu__top">
                <span className="wallet-menu__eyebrow">Connected wallet</span>
                <span className={`wallet-menu__network ${connectedChain ? "" : "is-warning"}`}>
                  <span
                    className={`status-dot status-dot--${connectedChain ? "online" : "unconfigured"}`}
                    aria-hidden="true"
                  />
                  {chainLabel}
                </span>
              </div>

              <div className="wallet-menu__address">
                <code>{account}</code>
                <button type="button" onClick={copyAddress} aria-label="Copy wallet address">
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                </button>
              </div>

              <div className="wallet-menu__divider" />

              <button type="button" className="wallet-menu__item" role="menuitem" onClick={copyAddress}>
                {copied ? <Check size={15} /> : <Copy size={15} />}
                {copied ? "Copied" : "Copy address"}
              </button>
              <button
                type="button"
                className="wallet-menu__item wallet-menu__item--danger"
                role="menuitem"
                onClick={handleDisconnect}
              >
                <LogOut size={15} />
                Disconnect
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
