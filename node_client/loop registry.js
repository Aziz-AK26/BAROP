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

// IPFS client
const ipfs = create({ url: process.env.IPFS_URL || 'http://127.0.0.1:5001' });

// Ethers v6 provider + wallet
const provider = new ethers.JsonRpcProvider(process.env.RPC_URL);
const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
const registry = new ethers.Contract(process.env.REGISTRY_ADDR, abi, wallet);

async function pullAndSave(cid, saveDir) {
  const stream = ipfs.cat(cid);
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const buf = Buffer.concat(chunks);
  const filePath = path.join(saveDir, `${cid}.model`);
  fs.writeFileSync(filePath, buf);
  return filePath;
}

async function mainLoop(nodeId, maxEpoch = 10) {
  let bestScore = -Infinity;
  let bestCid = null;
  let stale = 0;
  const saveDir = './data/tmp_models';
  if (!fs.existsSync(saveDir)) fs.mkdirSync(saveDir, { recursive: true });

  for (let r = 1; r <= maxEpoch; r++) {
    console.log(`\n=== epoch ${r} ===`);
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
      candidates.push({ cid, filePath, phi: out.phi });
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
    const tx = await registry.commit(r, newCid, chosen.cid, data.length, hyperHash, 0);
    await tx.wait();
    console.log('committed to chain', newCid);

    if (stale >= parseInt(process.env.P || '2') || r >= parseInt(process.env.RMAX || '10')) {
      // emit HALT on-chain: Status.HALT = 1
      const tx2 = await registry.commit(r, chosen.cid, chosen.cid, 0, hyperHash, 1);
      await tx2.wait();
      console.log('HALT committed; returning best model');
      return;
    }
  }
}

mainLoop('nodeA').catch(console.error);
