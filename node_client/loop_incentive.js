// node_client/loop.js
import { create } from 'ipfs-http-client';
import { ethers } from 'ethers';
import { spawnSync } from 'child_process';
import abiJson from '../artifacts/contracts/ModelRegistry.sol/ModelRegistry.json' assert { type: 'json' };
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

dotenv.config();

const abi = abiJson.abi;

// Minimal IncentiveManager ABI fragments we'll call from the client
const incentiveAbi = [
  "function stake(uint256 amount) external",
  "function unstake(uint256 amount) external",
  "function fundEpoch(uint256 epoch, uint256 amount) external",
  "function computeBudgetFromStakes(uint256 epoch) external",
  "function recordQuality(uint256 epoch, address committer, int256 signedQuality) external",
  "function finalizeEpoch(uint256 epoch) external",
  "function withdrawRewards() external",
  "function slash(address offender, uint256 penalty, uint256 nextEpoch) external",
  "function hasRole(bytes32 role, address account) view returns (bool)"
];

// IPFS client
const ipfs = create({ url: process.env.IPFS_URL || 'http://127.0.0.1:5001' });

// Ethers v6 provider + wallet
const provider = new ethers.JsonRpcProvider(process.env.RPC_URL);
const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
const registry = new ethers.Contract(process.env.REGISTRY_ADDR, abi, wallet);

// IncentiveManager instance (optional)
const INCENTIVE_ADDR = process.env.INCENTIVE_ADDR || '';
const incentive = INCENTIVE_ADDR ? new ethers.Contract(INCENTIVE_ADDR, incentiveAbi, wallet) : null;

// ADMIN_ROLE constant (same as contract: keccak256("ADMIN_ROLE"))
const ADMIN_ROLE = ethers.keccak256(ethers.toUtf8Bytes("ADMIN_ROLE"));

// helper: write file pulled from IPFS
async function pullAndSave(cid, saveDir) {
  const stream = ipfs.cat(cid);
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const buf = Buffer.concat(chunks);
  const filePath = path.join(saveDir, `${cid}.model`);
  fs.writeFileSync(filePath, buf);
  return filePath;
}

// ---------------------
// Incentive helpers
// ---------------------

async function hasAdminRole() {
  if (!incentive) return false;
  try {
    return await incentive.hasRole(ADMIN_ROLE, wallet.address);
  } catch (e) {
    console.warn('hasRole check failed', e.message || e);
    return false;
  }
}

async function stakeIfConfigured() {
  if (!incentive) return;
  const amt = process.env.STAKE_AMOUNT ? BigInt(process.env.STAKE_AMOUNT) : 0n;
  if (amt <= 0n) return;
  try {
    console.log(`Staking ${amt} tokens...`);
    const tx = await incentive.stake(amt);
    await tx.wait();
    console.log('Staked successfully');
  } catch (e) {
    console.error('stake failed:', e.message || e);
  }
}

async function fundEpochIfAdmin(epoch) {
  if (!incentive) return;
  const admin = await hasAdminRole();
  if (!admin) {
    console.log('Not admin: skipping fundEpoch.');
    return;
  }
  const amount = process.env.FUND_AMOUNT ? BigInt(process.env.FUND_AMOUNT) : 0n;
  if (amount <= 0n) {
    console.log('FUND_AMOUNT not set or zero, skipping fundEpoch.');
    return;
  }
  try {
    console.log(`Admin funding epoch ${epoch} with ${amount} tokens...`);
    const tx = await incentive.fundEpoch(epoch, amount);
    await tx.wait();
    console.log('Epoch funded');
  } catch (e) {
    console.error('fundEpoch failed:', e.message || e);
  }
}

async function computeBudgetIfAdmin(epoch) {
  if (!incentive) return;
  const admin = await hasAdminRole();
  if (!admin) {
    console.log('Not admin: skipping computeBudgetFromStakes.');
    return;
  }
  try {
    console.log(`Admin computing budget from stakes for epoch ${epoch}...`);
    const tx = await incentive.computeBudgetFromStakes(epoch);
    await tx.wait();
    console.log('Budget computed/on-chain updated');
  } catch (e) {
    console.error('computeBudgetFromStakes failed:', e.message || e);
  }
}

/**
 * Attempt to record quality for a committer.
 * NOTE: IncentiveManager.recordQuality is guarded by onlyRole(ADMIN_ROLE).
 * If this wallet isn't an admin the call will revert; we catch and log that.
 *
 * @param {number} epoch
 * @param {string} committerAddr
 * @param {number} signedQuality   // allow negatives if appropriate; contract clamps to >=0
 */
async function tryRecordQuality(epoch, committerAddr, signedQuality) {
  if (!incentive) return;
  try {
    console.log(`Attempting to record quality for ${committerAddr} epoch ${epoch} -> ${signedQuality}`);
    const tx = await incentive.recordQuality(epoch, committerAddr, signedQuality);
    await tx.wait();
    console.log('Quality recorded on-chain');
  } catch (e) {
    console.warn('recordQuality failed (likely missing ADMIN_ROLE or revert):', e.message || e);
  }
}

async function tryFinalizeEpoch(epoch) {
  if (!incentive) return;
  const admin = await hasAdminRole();
  if (!admin) {
    console.log('Not admin: skipping finalizeEpoch.');
    return;
  }
  try {
    console.log(`Finalizing epoch ${epoch}...`);
    const tx = await incentive.finalizeEpoch(epoch);
    await tx.wait();
    console.log('Epoch finalized');
  } catch (e) {
    console.error('finalizeEpoch failed:', e.message || e);
  }
}

async function tryWithdrawRewards() {
  if (!incentive) return;
  try {
    console.log('Withdrawing pending rewards (if any)...');
    const tx = await incentive.withdrawRewards();
    await tx.wait();
    console.log('Withdraw attempted (check token balance).');
  } catch (e) {
    console.error('withdrawRewards failed:', e.message || e);
  }
}

async function trySlash(offenderAddr, penalty, nextEpoch) {
  if (!incentive) return;
  const admin = await hasAdminRole();
  if (!admin) {
    console.log('Not admin: skipping slash.');
    return;
  }
  try {
    console.log(`Slashing ${offenderAddr} penalty=${penalty} nextEpoch=${nextEpoch}...`);
    const tx = await incentive.slash(offenderAddr, penalty, nextEpoch);
    await tx.wait();
    console.log('Slashed');
  } catch (e) {
    console.error('slash failed:', e.message || e);
  }
}

// ---------------------
// Main loop
// ---------------------

async function mainLoop(nodeId, maxEpoch = 10) {
  let bestScore = -Infinity;
  let bestCid = null;
  let stale = 0;
  const saveDir = './data/tmp_models';
  if (!fs.existsSync(saveDir)) fs.mkdirSync(saveDir, { recursive: true });

  // stake early if configured
  await stakeIfConfigured();

  for (let r = 1; r <= maxEpoch; r++) {
    console.log(`\n=== epoch ${r} ===`);

    // Optional admin step: compute budget from stakes for epoch r (if configured via env)
    if (process.env.COMPUTE_BUDGET_ON_START === '1') {
      await computeBudgetIfAdmin(r);
    }

    // Optional admin step: fund epoch directly (if configured)
    if (process.env.FUND_EPOCH_ON_START === '1') {
      await fundEpochIfAdmin(r);
    }

    // get committed indices for epoch r-1
    const indices = await registry.getCommitsForEpoch(r - 1);
    console.log('commit indices', indices.map(i => i.toString()));
    const candidates = [];
    for (let idx of indices) {
      const meta = await registry.getCommit(idx);
      const cid = meta[0];
      console.log('pull', cid);
      const filePath = await pullAndSave(cid, saveDir);
      // call python eval script which returns JSON with metric 'phi'
      const evalResp = spawnSync('python3', ['python/eval_model.py', filePath], { encoding: 'utf8' });
      if (evalResp.status !== 0) {
        console.error('eval failed', evalResp.stderr);
        continue;
      }
      const out = JSON.parse(evalResp.stdout);
      candidates.push({ cid, filePath, phi: out.phi, publisher: meta[1] });
    }

    if (candidates.length === 0) {
      console.log('no candidates, skipping');
      continue;
    }

    // select best candidate
    candidates.sort((a, b) => b.phi - a.phi);
    const chosen = candidates[0];
    console.log('chosen cid', chosen.cid, 'phi', chosen.phi);

    // warm-start fine-tune
    const tuneResp = spawnSync('python3', ['python/finetune.py', chosen.filePath], { encoding: 'utf8' });
    if (tuneResp.status !== 0) {
      console.error('finetune failed', tuneResp.stderr);
      continue;
    }
    const tuneOut = JSON.parse(tuneResp.stdout);
    const producedFile = tuneOut.out_path;
    const evalNew = spawnSync('python3', ['python/eval_model.py', producedFile], { encoding: 'utf8' });
    const newPhi = JSON.parse(evalNew.stdout).phi;
    console.log('after finetune phi', newPhi);

    // adaptive stopping
    const epsAbs = parseFloat(process.env.EPS_ABS || '0.0');
    const epsRel = parseFloat(process.env.EPS_REL || '0.0');
    const thr = epsAbs + epsRel * Math.max(bestScore, 0);
    if (r >= parseInt(process.env.RMIN || '1') && newPhi <= bestScore + thr) {
      stale += 1;
      console.log('stale++', stale);
    } else {
      stale = 0;
      if (newPhi > bestScore) {
        bestScore = newPhi;
        bestCid = ''; // will be set after adding to IPFS
      }
    }

    // add model to IPFS
    const data = fs.readFileSync(producedFile);
    const added = await ipfs.add({ path: producedFile, content: data }, { cidVersion: 1 });
    const newCid = added.cid.toString();
    console.log('pinned newCid', newCid);

    // on-chain commit (Status.UPDATE = 0)
    const hyperHash = ethers.keccak256(ethers.toUtf8Bytes('placeholder-hash'));
    try {
      const tx = await registry.commit(r, newCid, chosen.cid, data.length, hyperHash, 0);
      await tx.wait();
      console.log('committed to chain', newCid);
    } catch (e) {
      console.error('registry.commit failed:', e.message || e);
      // continue loop even if commit fails
    }

    // ---- Incentive hook: attempt to record quality for the publisher/committer ----
    // Use the evaluated phi as the "signedQuality" (convert to int). The contract clamps negatives to zero.
    const signedQuality = Math.floor(newPhi * 1000); // scale (example): adjust to desired units
    try {
      // If this client has ADMIN_ROLE it will succeed; otherwise it will fail and we catch it.
      await tryRecordQuality(r, chosen.publisher, signedQuality);
    } catch (e) {
      // captured inside tryRecordQuality
    }

    // optionally finalize epoch if configured to do so by an admin
    if (process.env.FINALIZE_EPOCH_ON_COMMIT === '1') {
      await tryFinalizeEpoch(r);
    }

    // optionally withdraw rewards if participant and configured
    if (process.env.WITHDRAW_AFTER_COMMIT === '1') {
      await tryWithdrawRewards();
    }

    if (stale >= parseInt(process.env.P || '2') || r >= parseInt(process.env.RMAX || '10')) {
      // emit HALT on-chain: Status.HALT = 1
      try {
        const tx2 = await registry.commit(r, chosen.cid, chosen.cid, 0, hyperHash, 1);
        await tx2.wait();
        console.log('HALT committed; returning best model');
      } catch (e) {
        console.error('HALT commit failed:', e.message || e);
      }
      return;
    }
  }
}

mainLoop('nodeA').catch(console.error);
