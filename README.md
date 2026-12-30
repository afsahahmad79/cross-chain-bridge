# Arcway — Cross-Chain Bridge Demo (Lock & Mint)

A complete educational **Lock & Mint** bridge between two EVM chains built with Solidity, Hardhat, an ethers.js v6 relayer, and a React dApp called **Arcway**.

Tokens are locked on Chain A and wrapped tokens are minted on Chain B. Burning wrapped tokens on Chain B unlocks the original tokens on Chain A.

> **Warning:** This uses a single trusted relayer and demo-only contracts. It is for learning, not production. For production, use an established protocol (Chainlink CCIP, LayerZero V2, Hyperlane, or Circle CCTP).

## Repository layout

```text
contracts/
  LockBridge.sol      Chain A — locks ERC-20 tokens and unlocks them on burn proofs
  MintBridge.sol      Chain B — mints wrapped tokens on lock proofs and burns them to bridge back
  WrappedToken.sol    Chain B — wrapped ERC-20, mintable/burnable only by MintBridge
  MockToken.sol       Chain A — demo ERC-20 with a 1,000,000 token initial supply
relayer/
  relayer.mjs         Node.js relayer (ethers v6) listening for Locked/Burned events
frontend/             Arcway React + Vite + TypeScript dApp
scripts/
  deploy.cjs          Deploys contracts and prints the frontend env values
test/
  Bridge.test.cjs     Hardhat contract tests
```

## Requirements

- Node.js 18+
- npm
- A browser wallet that injects an EIP-1193 provider (e.g. MetaMask) for the dApp

## Quick start

### 1. Install dependencies

```bash
npm install
npm run frontend:install
```

### 2. Compile and test contracts

```bash
npm run compile
npm test             # Hardhat contract tests
npm run test:frontend # Arcway unit tests (Vitest)
npm run test:all     # Both suites
```

### 3. Deploy contracts

- **Locally in-process** (Hardhat resets on exit — use a persistent local node if you need addresses to stay alive):

  ```bash
  npm run deploy:local
  ```

- **Ethereum Sepolia + Base Sepolia:**

  Copy `.env.example` to `.env` and fill in `DEPLOYER_PRIVATE_KEY`, `RELAYER_ADDRESS`, and the RPC URLs.

  ```bash
  npm run deploy:sepolia
  npm run deploy:baseSepolia
  ```

  The deploy script deploys `MockToken` + `LockBridge` on Chain A and `WrappedToken` + `MintBridge` on Chain B, calls `wrappedToken.setBridge(mintBridgeAddress)`, and prints the `VITE_*` lines to paste into `frontend/.env`.

### 4. Configure the relayer (root `.env`)

```bash
cp .env.example .env
```

Fill in:

```bash
CHAIN_A_RPC=...
CHAIN_B_RPC=...
LOCK_BRIDGE_ADDRESS=...
MINT_BRIDGE_ADDRESS=...
RELAYER_PRIVATE_KEY=...
RELAYER_ADDRESS=...
```

Start the relayer:

```bash
npm run relayer
```

The relayer listens for `Locked` on Chain A (calls `MintBridge.mint`) and `Burned` on Chain B (calls `LockBridge.unlock`), skipping events whose `targetChainId` does not match the destination chain or whose nonce was already processed.

### 5. Configure and run the Arcway dApp

```bash
cp frontend/.env.example frontend/.env
```

Fill in the frontend variables:

| Variable | Purpose |
| --- | --- |
| `VITE_CHAIN_A_CHAIN_ID` | Chain A chain ID (default `11155111` Sepolia) |
| `VITE_CHAIN_A_NAME` / `VITE_CHAIN_A_SHORT_NAME` | Display names |
| `VITE_CHAIN_A_RPC_URL` | Public RPC for reads and status polling |
| `VITE_CHAIN_A_EXPLORER_URL` | Block explorer base URL |
| `VITE_CHAIN_A_NATIVE_SYMBOL` | Native gas token symbol |
| `VITE_CHAIN_A_LOCK_BRIDGE_ADDRESS` | Deployed `LockBridge` on Chain A |
| `VITE_CHAIN_A_TOKEN_ADDRESS` | Deployed `MockToken` on Chain A |
| `VITE_CHAIN_B_CHAIN_ID` | Chain B chain ID (default `84532` Base Sepolia) |
| `VITE_CHAIN_B_NAME` / `VITE_CHAIN_B_SHORT_NAME` | Display names |
| `VITE_CHAIN_B_RPC_URL` | Public RPC for reads and status polling |
| `VITE_CHAIN_B_EXPLORER_URL` | Block explorer base URL |
| `VITE_CHAIN_B_NATIVE_SYMBOL` | Native gas token symbol |
| `VITE_CHAIN_B_MINT_BRIDGE_ADDRESS` | Deployed `MintBridge` on Chain B |
| `VITE_CHAIN_B_WRAPPED_TOKEN_ADDRESS` | Deployed `WrappedToken` on Chain B |

Then start the dev server:

```bash
npm run dev          # http://localhost:5173
npm run build        # type-check + production build into frontend/dist
npm run preview      # preview the production build
```

If any required address or chain ID is missing or invalid, the dApp shows a setup banner and disables bridging instead of failing. No real testnet deployment is included; you must deploy and fill in the addresses above.

> To bridge between two **local** Hardhat nodes, run them with distinct chain IDs (e.g. 31337 and 31338), deploy Chain A contracts to the first and Chain B contracts to the second, and point both the root `.env` and `frontend/.env` at those RPC URLs and addresses. `MockToken` is minted to the deployer; transfer some to your test wallet before bridging.

## Using Arcway

1. **Connect wallet** — click *Connect wallet* and approve the injected wallet connection.
2. **Pick a direction** — use the swap button to toggle **A → B** (lock & mint) or **B → A** (burn & unlock).
3. **Enter an amount** — the *Max* button fills your full source balance. The receive estimate updates live.
4. **Recipient** — defaults to your connected wallet; click the recipient line to send to a different address. Invalid addresses block submission.
5. **A → B** — if the `LockBridge` allowance is insufficient, the app first asks you to approve the exact amount, then calls `lock(recipient, amount, chainBId)`.
6. **B → A** — the app calls `burn(recipient, amount, chainAId)` on `MintBridge`.
7. **Switch network** — if your wallet is on the wrong chain for the source side, the primary button switches (or adds) the required network.
8. **Track the transfer** — after the source transaction confirms, the dApp records the nonce from the `Locked`/`Burned` receipt event and polls destination `processedNonces` every 8 seconds (plus a manual refresh). Balances and activity refresh when the relayer finalizes the transfer.

Transfer history is stored locally in your browser (`localStorage` key `arcway.bridge.transfers.v1`). It tracks nonces and transaction links; it is not a source of truth for bridge state.

## Architecture notes

- **Writes** go through the injected wallet (`BrowserProvider`) on the wallet's current network.
- **Reads, token metadata, and status polling** use public JSON-RPC providers from `VITE_CHAIN_*_RPC_URL`, so the UI still shows balances and bridge status before a wallet is connected.
- **Allowance** is checked live; the approval step is skipped when the existing allowance already covers the amount.
- **Nonces** are parsed strictly from the source receipt's `Locked`/`Burned` event. If the event cannot be decoded, the app reports the transaction hash instead of guessing a nonce.
- **Destination finalization** is confirmed via `MintBridge.processedNonces(nonce)` for A → B and `LockBridge.processedNonces(nonce)` for B → A.

## Root scripts

| Script | Description |
| --- | --- |
| `npm run compile` | Compile Solidity contracts |
| `npm test` | Run Hardhat contract tests |
| `npm run test:frontend` | Run Arcway unit tests |
| `npm run test:all` | Run both test suites sequentially |
| `npm run deploy:local` | Deploy to Hardhat's in-process network |
| `npm run deploy:sepolia` | Deploy Chain A contracts to Sepolia |
| `npm run deploy:baseSepolia` | Deploy Chain B contracts to Base Sepolia |
| `npm run relayer` | Start the relayer |
| `npm run frontend:install` | Install frontend dependencies |
| `npm run dev` | Start the Arcway dev server |
| `npm run build` | Type-check and build the dApp |
| `npm run preview` | Preview the production build |

## Security notes

- Never commit `.env`, `frontend/.env`, or private keys.
- The relayer key controls minting and unlocking; anyone with it controls bridge funds.
- The contracts are intentionally minimal demos: there is no fee, no pause, no upgradeability, no rate limit, and no decentralised message verification. Do not use with real funds.
