import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const DeployRewardToken = buildModule("DeployRewardToken", (m) => {
  const initialSupply = m.getParameter("initialSupply", "1000000000000000000000000"); // 1M tokens with 18 decimals

  const rewardToken = m.contract("RewardToken", [initialSupply]);

  return { rewardToken };
});

export default DeployRewardToken;