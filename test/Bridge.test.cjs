const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Cross-Chain Lock & Mint Bridge", function () {
  const CHAIN_A_ID = 11155111n;
  const CHAIN_B_ID = 84532n;
  const INITIAL_SUPPLY = ethers.parseEther("10000");
  const BRIDGE_AMOUNT = ethers.parseEther("250");

  async function deployFixture() {
    const [owner, relayer, user, recipient] = await ethers.getSigners();

    const MockToken = await ethers.getContractFactory("MockToken");
    const token = await MockToken.deploy("Demo Token", "DTKN", INITIAL_SUPPLY);
    await token.transfer(user.address, ethers.parseEther("1000"));

    const LockBridge = await ethers.getContractFactory("LockBridge");
    const lockBridge = await LockBridge.deploy(await token.getAddress(), relayer.address);

    const WrappedToken = await ethers.getContractFactory("WrappedToken");
    const wrappedToken = await WrappedToken.deploy("Wrapped Demo Token", "wDTKN");

    const MintBridge = await ethers.getContractFactory("MintBridge");
    const mintBridge = await MintBridge.deploy(await wrappedToken.getAddress(), relayer.address);

    await wrappedToken.setBridge(await mintBridge.getAddress());

    return { owner, relayer, user, recipient, token, lockBridge, wrappedToken, mintBridge };
  }

  it("locks on Chain A and mints on Chain B", async function () {
    const { relayer, user, recipient, token, lockBridge, wrappedToken, mintBridge } =
      await deployFixture();

    await token.connect(user).approve(await lockBridge.getAddress(), BRIDGE_AMOUNT);

    await expect(lockBridge.connect(user).lock(recipient.address, BRIDGE_AMOUNT, CHAIN_B_ID))
      .to.emit(lockBridge, "Locked")
      .withArgs(user.address, recipient.address, BRIDGE_AMOUNT, 1n, CHAIN_B_ID);

    expect(await token.balanceOf(await lockBridge.getAddress())).to.equal(BRIDGE_AMOUNT);

    await expect(mintBridge.connect(relayer).mint(recipient.address, BRIDGE_AMOUNT, 1n))
      .to.emit(mintBridge, "Minted")
      .withArgs(recipient.address, BRIDGE_AMOUNT, 1n);

    expect(await wrappedToken.balanceOf(recipient.address)).to.equal(BRIDGE_AMOUNT);
  });

  it("prevents replay attacks on mint", async function () {
    const { relayer, recipient, mintBridge } = await deployFixture();

    await mintBridge.connect(relayer).mint(recipient.address, BRIDGE_AMOUNT, 1n);

    await expect(
      mintBridge.connect(relayer).mint(recipient.address, BRIDGE_AMOUNT, 1n)
    ).to.be.revertedWithCustomError(mintBridge, "NonceAlreadyProcessed");
  });

  it("restricts mint and unlock to the relayer", async function () {
    const { user, recipient, lockBridge, mintBridge } = await deployFixture();

    await expect(
      mintBridge.connect(user).mint(recipient.address, BRIDGE_AMOUNT, 1n)
    ).to.be.revertedWithCustomError(mintBridge, "OnlyRelayer");

    await expect(
      lockBridge.connect(user).unlock(recipient.address, BRIDGE_AMOUNT, 1n)
    ).to.be.revertedWithCustomError(lockBridge, "OnlyRelayer");
  });

  it("burns on Chain B and unlocks on Chain A", async function () {
    const { relayer, user, recipient, token, lockBridge, wrappedToken, mintBridge } =
      await deployFixture();

    // First bridge A -> B
    await token.connect(user).approve(await lockBridge.getAddress(), BRIDGE_AMOUNT);
    await lockBridge.connect(user).lock(recipient.address, BRIDGE_AMOUNT, CHAIN_B_ID);
    await mintBridge.connect(relayer).mint(recipient.address, BRIDGE_AMOUNT, 1n);

    // Then bridge B -> A
    const userBalanceBefore = await token.balanceOf(user.address);

    await expect(mintBridge.connect(recipient).burn(user.address, BRIDGE_AMOUNT, CHAIN_A_ID))
      .to.emit(mintBridge, "Burned")
      .withArgs(recipient.address, user.address, BRIDGE_AMOUNT, 1n, CHAIN_A_ID);

    expect(await wrappedToken.balanceOf(recipient.address)).to.equal(0n);

    await expect(lockBridge.connect(relayer).unlock(user.address, BRIDGE_AMOUNT, 1n))
      .to.emit(lockBridge, "Unlocked")
      .withArgs(user.address, BRIDGE_AMOUNT, 1n);

    expect(await token.balanceOf(user.address)).to.equal(userBalanceBefore + BRIDGE_AMOUNT);
  });
});
