import { useState, type FormEvent } from "react";
import {
  BrowserProvider,
  Contract,
  getAddress,
  type ContractTransactionResponse,
  type TransactionReceipt,
} from "ethers";
import {
  AlertTriangle,
  ArrowDownUp,
  ArrowRight,
  LockKeyhole,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";
import {
  CHAINS,
  isBridgeConfigured,
  isChainReady,
  isConfiguredAddress,
  type ChainConfig,
} from "../config/chains";
import {
  ERC20_ABI,
  LOCK_BRIDGE_ABI,
  LOCK_BRIDGE_INTERFACE,
  MINT_BRIDGE_ABI,
  MINT_BRIDGE_INTERFACE,
  parseBridgeNonce,
} from "../lib/bridge";
import { describeError } from "../lib/errors";
import {
  formatTokenAmount,
  parseAmountInput,
  sanitizeAmountInput,
  shortenAddress,
  toInputAmount,
} from "../lib/format";
import { getInjectedProvider } from "../lib/wallet";
import type { BridgeDirection, BridgeSnapshot, BridgeTransfer, ChainKey } from "../types";
import { ChainOrb, TokenMark } from "./Brand";

const BRIDGE_READY = isBridgeConfigured();

type BridgePhase = "idle" | "approving" | "locking" | "burning";

type ButtonIntent = "connect" | "switch" | "approve" | "bridge" | "busy" | "disabled";

interface BridgeCardProps {
  account: string | null;
  chainId: number | null;
  snapshot: BridgeSnapshot;
  onConnect: () => Promise<void>;
  onSwitchChain: (chain: ChainConfig) => Promise<void>;
  onTransferCreated: (transfer: BridgeTransfer) => void;
}

async function waitForReceipt(tx: ContractTransactionResponse): Promise<TransactionReceipt> {
  const receipt = await tx.wait();
  if (!receipt) {
    throw new Error(
      `Transaction ${tx.hash} was submitted but has not been confirmed yet. Check the explorer before retrying.`,
    );
  }
  return receipt;
}

function ChainPill({ chain }: { chain: ChainConfig }) {
  return (
    <span className="chain-pill">
      <ChainOrb chainKey={chain.key} size="sm" />
      <span>{chain.name}</span>
    </span>
  );
}

export function BridgeCard({
  account,
  chainId,
  snapshot,
  onConnect,
  onSwitchChain,
  onTransferCreated,
}: BridgeCardProps) {
  const [direction, setDirection] = useState<BridgeDirection>("A_TO_B");
  const [amount, setAmount] = useState("");
  const [recipientOverride, setRecipientOverride] = useState<string | null>(null);
  const [editingRecipient, setEditingRecipient] = useState(false);
  const [phase, setPhase] = useState<BridgePhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [swapCount, setSwapCount] = useState(0);

  const sourceKey: ChainKey = direction === "A_TO_B" ? "A" : "B";
  const destKey: ChainKey = direction === "A_TO_B" ? "B" : "A";
  const sourceChain = CHAINS[sourceKey];
  const destChain = CHAINS[destKey];

  const sourceSnapshot = sourceKey === "A" ? snapshot.chainA : snapshot.chainB;
  const destSnapshot = destKey === "A" ? snapshot.chainA : snapshot.chainB;
  const sourceToken = sourceSnapshot.token;
  const destToken = destSnapshot.token;

  const sourceBalance = sourceSnapshot.balance;
  const destBalance = destSnapshot.balance;
  const parsedAmount = parseAmountInput(amount, sourceToken.decimals);
  const insufficientBalance =
    parsedAmount !== null && sourceBalance !== null && parsedAmount > sourceBalance;

  const recipientValue = recipientOverride ?? account ?? "";
  const recipient = recipientValue.trim();
  const recipientValid = isConfiguredAddress(recipient);

  const recipientHintError = editingRecipient && recipient.length > 0 && !recipientValid;
  const isBusy = phase !== "idle";
  const routeReady = BRIDGE_READY && isChainReady(sourceChain) && isChainReady(destChain);

  const needsApproval =
    direction === "A_TO_B" &&
    parsedAmount !== null &&
    (snapshot.chainA.allowance === null || parsedAmount > snapshot.chainA.allowance);

  const formattedSourceBalance =
    sourceBalance === null ? "—" : formatTokenAmount(sourceBalance, sourceToken.decimals, 4);
  const formattedDestBalance =
    destBalance === null ? "—" : formatTokenAmount(destBalance, destToken.decimals, 4);
  const estimatedReceive =
    parsedAmount === null ? "0.00" : formatTokenAmount(parsedAmount, destToken.decimals, 6);

  let buttonLabel: string;
  let buttonIntent: ButtonIntent;

  if (isBusy) {
    buttonLabel =
      phase === "approving"
        ? "Approving token…"
        : phase === "locking"
          ? "Confirming lock…"
          : "Confirming burn…";
    buttonIntent = "busy";
  } else if (!routeReady) {
    buttonLabel = "Bridge not configured";
    buttonIntent = "disabled";
  } else if (!account) {
    buttonLabel = "Connect wallet";
    buttonIntent = "connect";
  } else if (chainId !== sourceChain.chainId) {
    buttonLabel = `Switch to ${sourceChain.name}`;
    buttonIntent = "switch";
  } else if (editingRecipient && !recipient) {
    buttonLabel = "Enter recipient address";
    buttonIntent = "disabled";
  } else if (!recipientValid) {
    buttonLabel = "Invalid recipient address";
    buttonIntent = "disabled";
  } else if (amount.trim() === "") {
    buttonLabel = "Enter an amount";
    buttonIntent = "disabled";
  } else if (parsedAmount === null) {
    buttonLabel = "Enter an amount greater than 0";
    buttonIntent = "disabled";
  } else if (insufficientBalance) {
    buttonLabel = `Insufficient ${sourceToken.symbol} balance`;
    buttonIntent = "disabled";
  } else if (needsApproval) {
    buttonLabel = `Approve & Bridge ${sourceToken.symbol}`;
    buttonIntent = "approve";
  } else {
    buttonLabel = `Bridge ${sourceToken.symbol} to ${destChain.shortName}`;
    buttonIntent = "bridge";
  }

  function handleSwap() {
    if (isBusy) return;
    setDirection((current) => (current === "A_TO_B" ? "B_TO_A" : "A_TO_B"));
    setAmount("");
    setError(null);
    setSwapCount((count) => count + 1);
  }

  function handleMax() {
    if (sourceBalance === null || isBusy) return;
    setAmount(toInputAmount(sourceBalance, sourceToken.decimals));
    setError(null);
  }

  function startEditRecipient() {
    if (!account || isBusy) return;
    setRecipientOverride(account);
    setEditingRecipient(true);
    setError(null);
  }

  function resetRecipient() {
    setRecipientOverride(null);
    setEditingRecipient(false);
    setError(null);
  }

  function recordTransfer(
    receipt: TransactionReceipt,
    sender: string,
    recipientAddress: string,
    amountWei: bigint,
  ) {
    const nonce = parseBridgeNonce(receipt, direction, sourceChain.bridgeAddress);
    if (nonce === null) {
      throw new Error(
        `The source transaction ${receipt.hash} confirmed, but its bridge nonce could not be read. Check the explorer before retrying.`,
      );
    }

    onTransferCreated({
      id: `${direction}:${receipt.hash}:${nonce.toString()}`,
      direction,
      nonce: nonce.toString(),
      amount: amountWei.toString(),
      decimals: sourceToken.decimals,
      sourceSymbol: sourceToken.symbol,
      destSymbol: destToken.symbol,
      sender,
      recipient: recipientAddress,
      sourceTxHash: receipt.hash,
      sourceChainId: sourceChain.chainId,
      destChainId: destChain.chainId,
      sourceBridgeAddress: sourceChain.bridgeAddress,
      destBridgeAddress: destChain.bridgeAddress,
      timestamp: Date.now(),
      status: "pending",
    });

    setAmount("");
    setRecipientOverride(null);
    setEditingRecipient(false);
  }

  async function executeBridge(amountWei: bigint, recipientAddressInput: string) {
    const injected = getInjectedProvider();
    if (!injected) {
      throw new Error(
        "No EVM wallet detected. Install MetaMask or another injected wallet to continue.",
      );
    }

    const browserProvider = new BrowserProvider(injected);
    const signer = await browserProvider.getSigner();
    const network = await browserProvider.getNetwork();
    if (Number(network.chainId) !== sourceChain.chainId) {
      throw new Error(`Your wallet is on the wrong network. Switch to ${sourceChain.name} and try again.`);
    }

    const sender = await signer.getAddress();
    const recipientAddress = getAddress(recipientAddressInput);

    if (direction === "A_TO_B") {
      const token = new Contract(sourceChain.tokenAddress, ERC20_ABI, signer);
      const onChainAllowance = (await token.allowance(sender, sourceChain.bridgeAddress)) as bigint;

      if (onChainAllowance < amountWei) {
        setPhase("approving");
        const approvalTx = (await token.approve(sourceChain.bridgeAddress, amountWei)) as ContractTransactionResponse;
        await waitForReceipt(approvalTx);
      }

      setPhase("locking");
      const bridge = new Contract(sourceChain.bridgeAddress, LOCK_BRIDGE_ABI, signer);
      const lockTx = (await bridge.lock(recipientAddress, amountWei, destChain.chainId)) as ContractTransactionResponse;
      const receipt = await waitForReceipt(lockTx);
      recordTransfer(receipt, sender, recipientAddress, amountWei);
    } else {
      setPhase("burning");
      const bridge = new Contract(sourceChain.bridgeAddress, MINT_BRIDGE_ABI, signer);
      const burnTx = (await bridge.burn(recipientAddress, amountWei, destChain.chainId)) as ContractTransactionResponse;
      const receipt = await waitForReceipt(burnTx);
      recordTransfer(receipt, sender, recipientAddress, amountWei);
    }

    setPhase("idle");
  }

  async function handlePrimary() {
    if (isBusy || buttonIntent === "disabled" || buttonIntent === "busy") return;
    setError(null);

    try {
      if (buttonIntent === "connect") {
        await onConnect();
        return;
      }
      if (buttonIntent === "switch") {
        await onSwitchChain(sourceChain);
        return;
      }

      if (buttonIntent !== "approve" && buttonIntent !== "bridge") return;
      if (!account || parsedAmount === null || !recipientValid) return;

      await executeBridge(parsedAmount, recipient);
    } catch (caught) {
      const iface = direction === "A_TO_B" ? LOCK_BRIDGE_INTERFACE : MINT_BRIDGE_INTERFACE;
      const fallback = "The transaction could not be completed. Please try again.";
      setError(
        describeError(
          caught,
          fallback,
          buttonIntent === "approve" || buttonIntent === "bridge" || isBusy ? iface : undefined,
        ),
      );
      setPhase("idle");
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void handlePrimary();
  }

  return (
    <section className="bridge-card" id="bridge" aria-labelledby="bridge-title">
      <div className="bridge-card__glow" aria-hidden="true" />

      <header className="bridge-head">
        <div>
          <p className="card-kicker">Bridge</p>
          <h2 id="bridge-title">Transfer tokens</h2>
        </div>
        <span className="route-badge">
          <LockKeyhole size={13} aria-hidden="true" />
          Lock &amp; Mint
        </span>
      </header>

      <form onSubmit={handleSubmit} noValidate>
        <div className="amount-panel">
          <div className="panel-top">
            <span className="panel-label">From</span>
            <ChainPill chain={sourceChain} />
          </div>

          <div className="amount-row">
            <input
              className="amount-input"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              spellCheck={false}
              placeholder="0.00"
              aria-label={`Amount of ${sourceToken.symbol} to bridge`}
              value={amount}
              onChange={(event) => {
                setAmount(sanitizeAmountInput(event.target.value, sourceToken.decimals));
                setError(null);
              }}
              disabled={isBusy}
            />
            <div className="token-chip" title={sourceToken.name}>
              <TokenMark symbol={sourceToken.symbol} chainKey={sourceKey} />
              <span>{sourceToken.symbol}</span>
            </div>
          </div>

          <div className="panel-bottom">
            <span className="balance-line">
              Balance: <strong>{formattedSourceBalance}</strong>
            </span>
            <button
              type="button"
              className="max-button"
              onClick={handleMax}
              disabled={sourceBalance === null || sourceBalance === 0n || isBusy}
            >
              Max
            </button>
          </div>
        </div>

        <div className="swap-divider">
          <span className="swap-divider__line" aria-hidden="true" />
          <button
            type="button"
            className="swap-button"
            onClick={handleSwap}
            disabled={isBusy}
            aria-label="Switch bridge direction"
            title="Switch direction"
          >
            <span
              className={`swap-button__icon ${swapCount > 0 ? "is-animated" : ""}`}
              key={swapCount}
            >
              <ArrowDownUp size={18} aria-hidden="true" />
            </span>
          </button>
          <span className="swap-divider__line" aria-hidden="true" />
        </div>

        <div className="amount-panel amount-panel--destination">
          <div className="panel-top">
            <span className="panel-label">To</span>
            <ChainPill chain={destChain} />
          </div>

          <div className="amount-row">
            <div className="amount-output" aria-live="polite">
              {estimatedReceive}
            </div>
            <div className="token-chip" title={destToken.name}>
              <TokenMark symbol={destToken.symbol} chainKey={destKey} />
              <span>{destToken.symbol}</span>
            </div>
          </div>

          <div className="panel-bottom">
            <span className="balance-line">
              Balance: <strong>{formattedDestBalance}</strong>
            </span>
            <span className="receive-label">You receive</span>
          </div>
        </div>

        <div className="bridge-details">
          <div className="detail-row detail-row--recipient">
            <span className="detail-label">Recipient</span>
            {editingRecipient ? (
              <div className={`recipient-edit ${recipientHintError ? "has-error" : ""}`}>
                <input
                  type="text"
                  className="recipient-input"
                  placeholder="0x…"
                  aria-label="Recipient address"
                  aria-invalid={recipientHintError}
                  autoComplete="off"
                  spellCheck={false}
                  value={recipientOverride ?? ""}
                  onChange={(event) => {
                    setRecipientOverride(event.target.value);
                    setError(null);
                  }}
                  disabled={isBusy}
                  autoFocus
                />
                <button
                  type="button"
                  className="recipient-reset"
                  onClick={resetRecipient}
                  disabled={isBusy}
                  aria-label="Use connected wallet as recipient"
                  title="Use connected wallet"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="recipient-display"
                onClick={startEditRecipient}
                disabled={!account || isBusy}
                title={account ? "Send to a different address" : "Connect a wallet first"}
              >
                <span className="recipient-avatar" aria-hidden="true">
                  {account ? account.slice(2, 4).toUpperCase() : "—"}
                </span>
                <span className="recipient-display__text">
                  {account ? `${shortenAddress(account, 4)} · You` : "Connect wallet"}
                </span>
                <Pencil size={12} aria-hidden="true" />
              </button>
            )}
          </div>

          {recipientHintError && (
            <p className="recipient-hint" role="alert">
              Enter a valid EVM address starting with 0x.
            </p>
          )}

          <div className="detail-row">
            <span className="detail-label">Rate</span>
            <strong className="detail-value">
              1 {sourceToken.symbol} = 1 {destToken.symbol}
            </strong>
          </div>
          <div className="detail-row">
            <span className="detail-label">Bridge fee</span>
            <strong className="detail-value detail-value--free">0% · Free</strong>
          </div>
          <div className="detail-row">
            <span className="detail-label">Estimated time</span>
            <strong className="detail-value">~30 seconds</strong>
          </div>
        </div>

        {needsApproval &&
          direction === "A_TO_B" &&
          account &&
          chainId === sourceChain.chainId &&
          !isBusy && (
            <div className="approval-note">
              <ShieldCheck size={14} aria-hidden="true" />
              <span>Token approval comes first. You&apos;ll confirm twice: approve, then lock.</span>
            </div>
          )}

        <button
          type="submit"
          className={`primary-button ${
            buttonIntent === "disabled" ? "primary-button--muted" : ""
          } ${isBusy ? "primary-button--busy" : ""}`}
          disabled={buttonIntent === "disabled" || isBusy}
          aria-busy={isBusy}
        >
          {isBusy ? (
            <span className="spinner spinner--dark" aria-hidden="true" />
          ) : buttonIntent === "connect" ? (
            <Wallet size={17} aria-hidden="true" />
          ) : buttonIntent === "switch" ? (
            <RefreshCw size={17} aria-hidden="true" />
          ) : buttonIntent === "approve" ? (
            <ShieldCheck size={17} aria-hidden="true" />
          ) : buttonIntent === "bridge" ? (
            <ArrowRight size={17} aria-hidden="true" />
          ) : null}
          <span>{buttonLabel}</span>
        </button>
      </form>

      {error && (
        <div className="inline-error" role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss error">
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      <p className="bridge-footnote">
        <ShieldCheck size={13} aria-hidden="true" />
        Non-custodial lock &amp; mint · Relayer-secured
      </p>
    </section>
  );
}
