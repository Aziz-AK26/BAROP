// ignition/modules/DeployFLSystem.js
import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const DeployFLSystem = buildModule("DeployFLSystem", (m) => {
  // --------------------------
  // CONFIG PARAMS
  // --------------------------
  const rewardToken = m.getParameter("rewardToken", "0x5FbDB2315678afecb367f032d93F642f64180aa3"); // existing ERC20 token address
  const gammaNum = m.getParameter("gammaNum", 1);
  const gammaDen = m.getParameter("gammaDen", 1);
  const minStake = m.getParameter("minStake", 1000); // example default
  const reserveShareNum = m.getParameter("reserveShareNum", 1);
  const reserveShareDen = m.getParameter("reserveShareDen", 2);

  // --------------------------
  // DEPLOYMENTS
  // --------------------------
  const modelRegistry = m.contract("ModelRegistry", [m.getAccount(0)]);

  const incentiveManager = m.contract("IncentiveManager", [
    rewardToken,
    modelRegistry,
    gammaNum,
    gammaDen,
    minStake,
    reserveShareNum,
    reserveShareDen,
  ]);

  return { modelRegistry, incentiveManager };
});

export default DeployFLSystem;

// Usage npx hardhat ignition deploy ./ignition/modules/DeployFLSystem.js   --parameters '{"rewardToken":"0x5FbDB2315678afecb367f032d93F642f64180aa3","gammaNum":1,"gammaDen":10,"minStake":1000,"reserveShareNum":1,"reserveShareDen":2}'