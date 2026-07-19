// This setup uses Hardhat Ignition to manage smart contract deployments.
// Learn more about it at https://hardhat.org/ignition

const { buildModule } = require("@nomicfoundation/hardhat-ignition/modules");

module.exports = buildModule("ModelRegistryModule", (m) => {
  // Example parameters – you can adjust/remove as needed
  const registryOwner = m.getParameter("registryOwner", m.getAccount(0));

  // Deploy the ModelRegistry contract
  const modelRegistry = m.contract("ModelRegistry", [registryOwner]);

  return { modelRegistry };
});
