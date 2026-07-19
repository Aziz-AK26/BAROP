// scripts/publishModel.js
// Load environment variables
import dotenv from "dotenv";
dotenv.config();
import fs from "fs";
import { create } from "ipfs-http-client";
import { ethers } from "ethers";
import ModelRegistryArtifact from "../artifacts/contracts/ModelRegistry.sol/ModelRegistry.json" with { type: "json" };
import { keccak256, toUtf8Bytes } from "ethers";


async function main() {
  const IPFS_URL = process.env.IPFS_URL || 'http://127.0.0.1:5001';
  const provider = new ethers.JsonRpcProvider(process.env.RPC_URL || "http://127.0.0.1:8545");
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  const registryAddress = process.env.REGISTRY_ADDR;

  const ipfs = create({ url: IPFS_URL });

  // modelPath: file to upload (e.g., deterministic-saved-model.json or .bin)
  const modelPath = process.argv[2];
  if (!modelPath) throw new Error("Usage: node publishModel.js <modelFile>");

  const content = fs.readFileSync(modelPath);
  const added = await ipfs.add({ path: modelPath, content }, { cidVersion: 1 });
  const cid = added.cid.toString();
  console.log("Added to IPFS:", cid);

  // sample metadata values
  const parentCid = process.env.PARENT_CID || "";
  const sizeBytes = content.length;
  const hyperHash = keccak256(toUtf8Bytes("hyperparams:example"));
  
  // commit on-chain
  const registry = new ethers.Contract(registryAddress, ModelRegistryArtifact.abi, wallet);
  const tx = await registry.commit(0, cid, parentCid, sizeBytes, hyperHash, 0 /*Status.UPDATE = 0*/);
  const receipt = await tx.wait();
  console.log("Committed tx:", receipt.transactionHash);
}
main().catch(console.error);
