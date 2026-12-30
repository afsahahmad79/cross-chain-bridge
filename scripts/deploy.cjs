const hre = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const networkName = hre.network.name;
  const relayerAddress = process.env.RELAYER_ADDRESS || deployer.address;

  console.log(`Deploying on network: ${networkName}`);
  console.log(`Deployer: ${deployer.address}`);
  console.log(`Relayer:  ${relayerAddress}\n`);

  if (networkName === "sepolia" || networkName === "hardhat" || networkName === "localhost") {
    const MockToken = await hre.ethers.getContractFactory("MockToken");
    const initialSupply = hre.ethers.parseEther("1000000");
    const token = await MockToken.deploy("Demo Token", "DTKN", initialSupply);
    await token.waitForDeployment();
    const tokenAddress = await token.getAddress();

    const LockBridge = await hre.ethers.getContractFactory("LockBridge");
    const lockBridge = await LockBridge.deploy(tokenAddress, relayerAddress);
    await lockBridge.waitForDeployment();
    const lockBridgeAddress = await lockBridge.getAddress();

    console.log("Chain A deployed:");
    console.log(`  MockToken:  ${tokenAddress}`);
    console.log(`  LockBridge: ${lockBridgeAddress}`);
    console.log("  Add to frontend/.env:");
    console.log(`  VITE_CHAIN_A_LOCK_BRIDGE_ADDRESS=${lockBridgeAddress}`);
    console.log(`  VITE_CHAIN_A_TOKEN_ADDRESS=${tokenAddress}\n`);
  }

  if (networkName === "baseSepolia" || networkName === "hardhat" || networkName === "localhost") {
    const WrappedToken = await hre.ethers.getContractFactory("WrappedToken");
    const wrappedToken = await WrappedToken.deploy("Wrapped Demo Token", "wDTKN");
    await wrappedToken.waitForDeployment();
    const wrappedTokenAddress = await wrappedToken.getAddress();

    const MintBridge = await hre.ethers.getContractFactory("MintBridge");
    const mintBridge = await MintBridge.deploy(wrappedTokenAddress, relayerAddress);
    await mintBridge.waitForDeployment();
    const mintBridgeAddress = await mintBridge.getAddress();

    const tx = await wrappedToken.setBridge(mintBridgeAddress);
    await tx.wait();

    console.log("Chain B deployed:");
    console.log(`  WrappedToken: ${wrappedTokenAddress}`);
    console.log(`  MintBridge:   ${mintBridgeAddress}`);
    console.log("  WrappedToken.bridge set to MintBridge");
    console.log("  Add to frontend/.env:");
    console.log(`  VITE_CHAIN_B_MINT_BRIDGE_ADDRESS=${mintBridgeAddress}`);
    console.log(`  VITE_CHAIN_B_WRAPPED_TOKEN_ADDRESS=${wrappedTokenAddress}\n`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
