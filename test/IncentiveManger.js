const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("IncentiveManager", function () {
  let token, registry, manager;
  let owner, alice, bob;

  beforeEach(async function () {
    [owner, alice, bob] = await ethers.getSigners();

    //  Use RewardToken contract
    const RewardToken = await ethers.getContractFactory("RewardToken");
    token = await RewardToken.deploy(ethers.parseEther("10000000"));
    await token.waitForDeployment();

    const ModelRegistry = await ethers.getContractFactory("ModelRegistry");
    registry = await ModelRegistry.deploy(owner);
    await registry.waitForDeployment();

    const IncentiveManager = await ethers.getContractFactory("IncentiveManager");
    manager = await IncentiveManager.deploy(
      await token.getAddress(),
      await registry.getAddress(),
      1, //"gammaNum"
      10, //"gammaDen"
      1000, //minStake"
      1, //    "reserveShareNum"
      2 //"reserveShareDen"
    );
    await manager.waitForDeployment();

      // Mint tokens to Alice and Bob too (assuming RewardToken has mint)
    await token.transfer(alice.address, ethers.parseEther("100000"));
    await token.transfer(bob.address, ethers.parseEther("100000"));

    // approve IncentiveManager to move tokens
    await token.connect(owner).approve(await manager.getAddress(), ethers.parseEther("1000000"));
    await token.connect(alice).approve(await manager.getAddress(), ethers.parseEther("1000000"));
    await token.connect(bob).approve(await manager.getAddress(), ethers.parseEther("1000000"));
  });

  it("should allow staking and unstaking", async function () {
   
    await manager.connect(alice).stake(ethers.parseEther("1000"));
    expect(await manager.stakes(alice.address)).to.equal(ethers.parseEther("1000"));

    await manager.connect(alice).unstake(ethers.parseEther("500"));
    expect(await manager.stakes(alice.address)).to.equal(ethers.parseEther("500"));
  });

   
  it("should allocate rewards after finalizeEpoch", async function () {
    // Alice & Bob stake
    await manager.connect(alice).stake(ethers.parseEther("1000"));
    await manager.connect(bob).stake(ethers.parseEther("1000"));

    // Admin funds epoch 1
    await manager.fundEpoch(1, ethers.parseEther("1000"));

    // grant roles to committer and finalizer
    await registry.connect(owner).grantCommitter(alice.address);
    await registry.connect(owner).grantCommitter(bob.address);
    await registry.connect(owner).grantFinalizer(owner.address);


    // Both commit a model for epoch 1
    await registry.connect(alice).commit(1, "cidAlice", "", 1234, ethers.keccak256(ethers.toUtf8Bytes("hyperAlice")), 0);
    await registry.connect(bob).commit(1, "cidBob", "", 5678, ethers.keccak256(ethers.toUtf8Bytes("hyperBob")), 0);

    // Record qualities
    await manager.recordQuality(1, alice.address, 80);
    await manager.recordQuality(1, bob.address, 20);

    // Finalize
    await manager.finalizeEpoch(1);

    // Check reward queue
    const pendingAlice = await manager.pendingRewards(alice.address);
    const pendingBob = await manager.pendingRewards(bob.address);

    expect(pendingAlice).to.equal(ethers.parseEther("800")); // 80% of 1000
    expect(pendingBob).to.equal(ethers.parseEther("200"));   // 20% of 1000
  });

 
  it("should slash a participant", async function () {
    await manager.connect(alice).stake(ethers.parseEther("1000"));
    await manager.slash(alice.address, ethers.parseEther("200"), 2);
    expect(await manager.stakes(alice.address)).to.equal(ethers.parseEther("800"));
  });
});
