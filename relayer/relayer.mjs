import "dotenv/config";
import { ethers } from "ethers";

const LOCK_BRIDGE_ABI = [
  "event Locked(address indexed sender, address indexed recipient, uint256 amount, uint256 indexed nonce, uint256 targetChainId)",
  "function unlock(address recipient, uint256 amount, uint256 sourceNonce) external",
  "function processedNonces(uint256) view returns (bool)",
];

const MINT_BRIDGE_ABI = [
  "event Burned(address indexed sender, address indexed recipient, uint256 amount, uint256 indexed nonce, uint256 targetChainId)",
  "function mint(address recipient, uint256 amount, uint256 sourceNonce) external",
  "function processedNonces(uint256) view returns (bool)",
];

const {
  CHAIN_A_RPC,
  CHAIN_B_RPC,
  LOCK_BRIDGE_ADDRESS,
  MINT_BRIDGE_ADDRESS,
  RELAYER_PRIVATE_KEY,
} = process.env;

if (
  !CHAIN_A_RPC ||
  !CHAIN_B_RPC ||
  !LOCK_BRIDGE_ADDRESS ||
  !MINT_BRIDGE_ADDRESS ||
  !RELAYER_PRIVATE_KEY
) {
  throw new Error("Missing required environment variables. Check .env.example");
}

const providerA = new ethers.JsonRpcProvider(CHAIN_A_RPC);
const providerB = new ethers.JsonRpcProvider(CHAIN_B_RPC);

const walletA = new ethers.Wallet(RELAYER_PRIVATE_KEY, providerA);
const walletB = new ethers.Wallet(RELAYER_PRIVATE_KEY, providerB);

const lockBridge = new ethers.Contract(LOCK_BRIDGE_ADDRESS, LOCK_BRIDGE_ABI, walletA);
const mintBridge = new ethers.Contract(MINT_BRIDGE_ADDRESS, MINT_BRIDGE_ABI, walletB);

const { chainId: chainAId } = await providerA.getNetwork();
const { chainId: chainBId } = await providerB.getNetwork();

console.log(`Relayer started:`);
console.log(`  Chain A (${chainAId}) LockBridge: ${LOCK_BRIDGE_ADDRESS}`);
console.log(`  Chain B (${chainBId}) MintBridge: ${MINT_BRIDGE_ADDRESS}`);
console.log(`  Relayer address: ${walletA.address}`);

// Chain A -> Chain B: listen for Locked, call mint
lockBridge.on("Locked", async (sender, recipient, amount, nonce, targetChainId) => {
  try {
    if (targetChainId !== chainBId) {
      console.log(`[A->B] Ignoring nonce ${nonce}: targetChainId ${targetChainId} != ${chainBId}`);
      return;
    }

    const alreadyProcessed = await mintBridge.processedNonces(nonce);
    if (alreadyProcessed) {
      console.log(`[A->B] Nonce ${nonce} already processed, skipping.`);
      return;
    }

    console.log(`[A->B] Locked by ${sender} -> minting ${amount} to ${recipient} (nonce ${nonce})`);
    const tx = await mintBridge.mint(recipient, amount, nonce);
    const receipt = await tx.wait();
    console.log(`[A->B] Minted in tx ${receipt.hash}`);
  } catch (err) {
    console.error(`[A->B] Error processing nonce ${nonce}:`, err.message);
  }
});

// Chain B -> Chain A: listen for Burned, call unlock
mintBridge.on("Burned", async (sender, recipient, amount, nonce, targetChainId) => {
  try {
    if (targetChainId !== chainAId) {
      console.log(`[B->A] Ignoring nonce ${nonce}: targetChainId ${targetChainId} != ${chainAId}`);
      return;
    }

    const alreadyProcessed = await lockBridge.processedNonces(nonce);
    if (alreadyProcessed) {
      console.log(`[B->A] Nonce ${nonce} already processed, skipping.`);
      return;
    }

    console.log(`[B->A] Burned by ${sender} -> unlocking ${amount} to ${recipient} (nonce ${nonce})`);
    const tx = await lockBridge.unlock(recipient, amount, nonce);
    const receipt = await tx.wait();
    console.log(`[B->A] Unlocked in tx ${receipt.hash}`);
  } catch (err) {
    console.error(`[B->A] Error processing nonce ${nonce}:`, err.message);
  }
});
