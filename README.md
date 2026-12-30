# Cross-Chain Bridge Demo (Lock & Mint)

A minimal educational **Lock & Mint** bridge between two EVM chains built with Solidity, Hardhat, and an ethers.js v6 relayer. Tokens are locked on the source chain and wrapped tokens are minted on the destination chain; burning wrapped tokens unlocks the original tokens back on the source chain.

> **Warning:** This uses a single trusted relayer for learning purposes. For production, use an established protocol (Chainlink CCIP, LayerZero V2, Hyperlane, or Circle CCTP).

## Files

- `contracts/LockBridge.sol` — Deployed on **Chain A**. Locks native ERC-20 tokens and unlocks them on burn proofs.
- `contracts/WrappedToken.sol` — Deployed on **Chain B**. Wrapped ERC-20 token mintable/burnable only by `MintBridge`.
- `contracts/MintBridge.sol` — Deployed on **Chain B**. Mints wrapped tokens on lock proofs and burns them to bridge back.
- `relayer/relayer.mjs` — Node.js relayer (`ethers` v6) that listens for `Locked`/`Burned` events and submits `mint`/`unlock`.

## Requirements

- Node.js 18+
- npm

## Run Instructions

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Compile contracts**
   ```bash
   npm run compile
   ```

3. **Run tests** (local Hardhat network, no funds needed)
   ```bash
   npm test
   ```

4. **Deploy contracts**

   - Locally (deploys to Hardhat's in-process network, so use a local node for persistent addresses):
     ```bash
     npm run deploy:local
     ```
   - To Ethereum Sepolia and Base Sepolia, first copy `.env.example` to `.env` and fill in `DEPLOYER_PRIVATE_KEY`, `RELAYER_ADDRESS`, and the RPC URLs:
     ```bash
     npm run deploy:sepolia
     npm run deploy:baseSepolia
     ```

   The deploy script deploys `MockToken` + `LockBridge` on Chain A and `WrappedToken` + `MintBridge` on Chain B, and calls `wrappedToken.setBridge(mintBridgeAddress)`.

5. **Configure the relayer**

   Copy the deployed addresses into `.env`:
   ```bash
   cp .env.example .env
   ```
   Fill in `CHAIN_A_RPC`, `CHAIN_B_RPC`, `LOCK_BRIDGE_ADDRESS`, `MINT_BRIDGE_ADDRESS`, `RELAYER_PRIVATE_KEY`, and `RELAYER_ADDRESS`.

6. **Start the relayer**
   ```bash
   npm run relayer
   ```

7. **Bridge tokens**
   - **A → B**: Approve `LockBridge` on Chain A, then call `lock(recipient, amount, chainBId)`.
   - **B → A**: Call `burn(recipient, amount, chainAId)` on `MintBridge` on Chain B.

> Never commit your `.env` file or private keys. `.env` is ignored by git.
