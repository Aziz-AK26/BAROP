const { loadFixture } = require("@nomicfoundation/hardhat-toolbox/network-helpers");
const { anyValue } = require("@nomicfoundation/hardhat-chai-matchers/withArgs");
const { expect } = require("chai");

describe("ModelRegistry", function () {
  async function deployRegistryFixture() {
    const [admin, committer, finalizer, other] = await ethers.getSigners();

    const ModelRegistry = await ethers.getContractFactory("ModelRegistry");
    const registry = await ModelRegistry.deploy(admin.address);

    // grant roles to committer and finalizer
    let tx = await registry.connect(admin).grantCommitter(committer.address);
    let receipt = await tx.wait();
    console.log("Gas (grantCommitter):", receipt.gasUsed.toString());

    tx = await registry.connect(admin).grantFinalizer(finalizer.address);
    receipt = await tx.wait();
    console.log("Gas (grantFinalizer):", receipt.gasUsed.toString());

    return { registry, admin, committer, finalizer, other };
  }

  describe("Deployment", function () {
    it("Should set the right admin", async function () {
      const { registry, admin } = await loadFixture(deployRegistryFixture);
      expect(await registry.hasRole(await registry.DEFAULT_ADMIN_ROLE(), admin.address)).to.equal(true);
    });
  });

  describe("Committer role", function () {
    it("Should check the right committer", async function () {
      const { registry, committer } = await loadFixture(deployRegistryFixture);
      expect(await registry.hasRole(await registry.COMMITTER_ROLE(), committer.address)).to.equal(true);
    });
  });

  describe("Commit function", function () {
    it("Should allow committer to commit a model", async function () {
      const { registry, committer } = await loadFixture(deployRegistryFixture);

      const tx = await registry.connect(committer).commit(
        1, // epoch
        "cid1",
        "",
        1234,
        ethers.encodeBytes32String("hyper1"),
        0 // Status.UPDATE
      );

      const receipt = await tx.wait();
      console.log("Gas (commit):", receipt.gasUsed.toString());

      const event = receipt.logs
        .map((l) => registry.interface.parseLog(l))
        .find((e) => e?.name === "Committed");

      expect(event.args.cid).to.equal("cid1");
      expect(event.args.publisher).to.equal(committer.address);
      expect(event.args.sizeBytes).to.equal(1234);

      expect(await registry.totalCommits()).to.equal(1);
    });
  });

  describe("Epoch finalization", function () {
    it("Should allow finalizer to finalize an epoch", async function () {
      const { registry, finalizer } = await loadFixture(deployRegistryFixture);

      const tx = await registry.connect(finalizer).finalizeEpoch(1);
      const receipt = await tx.wait();
      console.log("Gas (finalizeEpoch):", receipt.gasUsed.toString());

      await expect(tx)
        .to.emit(registry, "EpochFinalized")
        .withArgs(1, anyValue);
    });

    it("Should revert if caller is not a finalizer", async function () {
      const { registry, other } = await loadFixture(deployRegistryFixture);
      await expect(registry.connect(other).finalizeEpoch(1)).to.be.reverted;
    });
  });

  describe("Getters", function () {
    it("Should return commits for epoch", async function () {
      const { registry, committer } = await loadFixture(deployRegistryFixture);

      const tx = await registry.connect(committer).commit(
        5,
        "cid5",
        "cidParent",
        2048,
        ethers.encodeBytes32String("hyper5"),
        0
      );
      const receipt = await tx.wait();
      console.log("Gas (commit for getters):", receipt.gasUsed.toString());

      const indices = await registry.getCommitsForEpoch(5);
      expect(indices.length).to.equal(1);

      const commitData = await registry.getCommit(indices[0]);
      expect(commitData[0]).to.equal("cid5");
      expect(commitData[2]).to.equal("cidParent");
    });
  });

  describe("Role management", function () {
    it("Admin can grant and revoke committer", async function () {
      const { registry, admin, other } = await loadFixture(deployRegistryFixture);

      let tx = await registry.connect(admin).grantCommitter(other.address);
      let receipt = await tx.wait();
      console.log("Gas (grantCommitter other):", receipt.gasUsed.toString());

      expect(await registry.hasRole(await registry.COMMITTER_ROLE(), other.address)).to.equal(true);

      tx = await registry.connect(admin).revokeCommitter(other.address);
      receipt = await tx.wait();
      console.log("Gas (revokeCommitter):", receipt.gasUsed.toString());

      expect(await registry.hasRole(await registry.COMMITTER_ROLE(), other.address)).to.equal(false);
    });
  });
});
