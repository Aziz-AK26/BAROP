# BAROP

**Blockchain-Auditable and Adversary-Resilient Peer-to-Peer Learning for Collaborative Intrusion Detection in EV Charging Infrastructures**

BAROP is a distributed, selection-driven peer-to-peer learning framework for collaborative intrusion detection in electric vehicle (EV) charging infrastructures. It enables participants to collaboratively train intrusion detection models while preserving data locality and confidentiality, without requiring a trusted central aggregator.

The framework combines:

* decentralized validation-gated model selection;
* peer-to-peer model exchange and local fine-tuning;
* blockchain-based model provenance and auditability;
* off-chain storage for model artifacts;
* adversary-resilient collaborative learning;
* incentive-compatible rewards and penalties.

---

## Case Study: Collaborative Attack Detection in EV Charging Infrastructures

The repository provides a reproducible case study applying **BAROP** to collaborative intrusion detection in Electric Vehicle Supply Equipment (EVSE) networks.

EV charging infrastructures consist of distributed operators and heterogeneous devices that continuously generate telemetry, session information, authentication events, power measurements, and system-level signals. These data sources can reveal malicious activities and operational anomalies, but raw data cannot generally be centralized because of privacy, ownership, regulatory, and data-locality constraints.

BAROP enables multiple EVSE participants to collaboratively improve intrusion detection models without sharing their raw local data.

### How BAROP Works

Each participant:

1. trains or fine-tunes a local intrusion detection model using its private data;
2. publishes a verifiable model checkpoint and associated provenance information;
3. evaluates external peer checkpoints using its own private validation data;
4. selectively adopts models that provide sufficient validation utility;
5. locally fine-tunes the selected model;
6. commits the resulting model lineage and metadata for auditability;
7. receives rewards according to the quality and usefulness of its contribution.

This **validation-gated peer-to-peer learning process** allows participants to benefit from external knowledge while retaining control over their private datasets.

---

## Experimental Evaluation

The experimental evaluation focuses on adversarial collaborative learning, where a fraction of participating nodes may behave maliciously or contribute low-quality updates.

BAROP is evaluated against several decentralized and Byzantine-resilient baselines, including:

* Federated Averaging (**FedAvg**);
* Median aggregation;
* Trimmed Mean;
* Krum;
* Multi-Krum;
* LocalOnly learning;
* centralized eXtreme Gradient Boosting (**XGBoost**).

The evaluation considers multiple adversarial scenarios:

* model poisoning;
* label flipping;
* feature noise;
* free-riding;
* targeted backdoor attacks.

A matched same-setting benchmark evaluates the methods across **75 adversarial configurations**.

BAROP achieves:

* **0.992 average accuracy**;
* **0.891 average macro-F1**;
* **0.989 average weighted-F1**.

These results demonstrate the ability of BAROP to maintain strong detection performance under adversarial participation while outperforming decentralized and Byzantine-style baselines. The centralized XGBoost model serves as an upper-bound reference.

---

## Cross-Modality and Cross-Dataset Evaluation

To evaluate the robustness of the framework beyond a single telemetry modality, BAROP is further evaluated on heterogeneous EVSE data sources.

### Power Consumption

Under adversarial conditions, BAROP reaches:

* **0.791 macro-F1** for attack-group classification.

### HPC/Kernel Event Telemetry

Using hardware performance counter and kernel-event telemetry, BAROP reaches:

* **0.956 macro-F1** under adversarial conditions.

These results show that the framework remains applicable across substantially different EVSE telemetry modalities.

### CICIoT2023 Generalization

A further selected-class evaluation on the **CICIoT2023** dataset assesses the broader generalization of BAROP beyond EV charging infrastructure.

Under adversarial conditions, BAROP achieves:

* **0.906 accuracy**;
* **0.934 macro-F1**;
* **0.909 weighted-F1**.

---

## Key Features

### Decentralized Validation-Gated Learning

BAROP does not rely on a trusted central aggregator.

Participants evaluate external model checkpoints on their own private validation data and selectively adopt beneficial models. This allows model selection to reflect local data distributions while preserving data locality.

### Peer-to-Peer Model Exchange

Participants exchange model checkpoints rather than raw training data.

The learning process is therefore decentralized:

```text
Private Local Data
       │
       ▼
Local Model Training
       │
       ▼
Model Checkpoint
       │
       ├──────────────► Peer Validation
       │                      │
       │                      ▼
       │              Select Beneficial Model
       │                      │
       ▼                      ▼
Model Provenance ◄──── Local Fine-Tuning
       │
       ▼
Blockchain Audit Layer
```

### Blockchain-Based Model Provenance

The blockchain records the provenance of model updates, including:

* model identifiers;
* content identifiers;
* parent model references;
* model lineage;
* hyperparameter metadata;
* update status;
* learning-related events.

The blockchain acts as an auditable coordination and provenance layer rather than storing complete model artifacts directly.

### Off-Chain Model Storage

Model artifacts are stored off-chain to reduce blockchain storage and communication overhead.

The blockchain stores verifiable references and metadata associated with model checkpoints, enabling the reconstruction and verification of model lineage.

### Adversary Resilience

BAROP is designed to operate in the presence of malicious participants and adversarial updates.

The evaluation considers:

* model poisoning;
* label flipping;
* feature noise;
* free-riding;
* targeted backdoor attacks.

The validation-gated learning mechanism allows participants to evaluate the usefulness of received models before incorporating them into subsequent local training.

### Incentive-Compatible Participation

BAROP integrates a reward and penalty mechanism to encourage useful participation and discourage malicious behavior.

Participants can be rewarded according to the measured quality and utility of their contributions. Malicious or low-quality behavior may result in penalties and stake slashing.

---

# Smart Contract Architecture

The blockchain layer separates **model provenance management** from **incentive management**.

The main contracts are located in `contracts/`.

## `ModelRegistry.sol`

`ModelRegistry` manages the provenance and lineage of model checkpoints.

It records information such as:

* model content identifiers;
* parent model references;
* hyperparameter hashes;
* model metadata;
* update status;
* epoch-related information.

The registry provides an auditable representation of the decentralized learning process.

## `IncentiveManager.sol`

`IncentiveManager` implements the economic mechanisms of BAROP.

Its responsibilities include:

* participant staking;
* epoch budget management;
* contribution-quality recording;
* reward allocation;
* reward withdrawal;
* penalty and slashing operations;
* epoch finalization.

The incentive mechanism is designed to reward useful contributions while discouraging malicious or low-quality participation.

## `RewardToken.sol`

`RewardToken` is an ERC-20-compatible utility token used for:

* participant staking;
* reward distribution;
* economic penalties;
* incentive accounting.

---

# Contract Interaction Flow

A typical BAROP learning epoch follows the following sequence:

```text
Participant
    │
    │ 1. Stake tokens
    ▼
IncentiveManager
    │
    │ 2. Train local model
    ▼
Local Participant
    │
    │ 3. Publish model checkpoint
    ▼
ModelRegistry
    │
    │ 4. Evaluate peer checkpoints
    ▼
Private Validation Data
    │
    │ 5. Select beneficial models
    ▼
Local Fine-Tuning
    │
    │ 6. Commit model lineage
    ▼
ModelRegistry
    │
    │ 7. Record contribution quality
    ▼
IncentiveManager
    │
    │ 8. Finalize epoch and distribute rewards
    ▼
Participants
```

The main contract interactions are:

* **Node → `IncentiveManager.stake`**
  Stake tokens to participate in the learning process.

* **Administrator → `IncentiveManager.fundEpoch`**
  Allocate the reward budget for an epoch.

* **Node → `ModelRegistry.commit`**
  Commit a model checkpoint, parent reference, and associated metadata.

* **Auditor → `IncentiveManager.recordQuality`**
  Record contribution-quality information.

* **Participant → `IncentiveManager.withdrawRewards`**
  Withdraw accumulated rewards.

* **Finalizer → `IncentiveManager.finalizeEpoch`**
  Finalize an epoch and distribute the corresponding rewards.

* **Administrator → `IncentiveManager.slash`**
  Penalize participants for verified misbehavior.

---

# Incentive Mechanism

BAROP uses an incentive mechanism that links reward allocation to the quality and usefulness of participant contributions.

The mechanism is designed to:

* reward participants that provide useful model updates;
* discourage low-quality contributions;
* penalize malicious behavior;
* preserve budget balance;
* support auditable reward allocation.

The epoch-level budget-balance invariant is:

$$
\sum_i \pi_i^{(r)} = B^{(r)},
$$

where:

* $\pi_i^{(r)}$ is the reward allocated to participant $i$ in round $r$;
* $B^{(r)}$ is the available reward budget for round $r$.

The equality holds by construction during epoch finalization.

---

# Repository Structure

```text
.
├── contracts/
│   ├── ModelRegistry.sol
│   ├── IncentiveManager.sol
│   └── RewardToken.sol
│
├── test/
│   └── Solidity contract tests
│
├── node_client/
│   └── loop_incentive.js
│
├── experiments/
│   └── Reproducibility scripts and experimental pipelines
│
├── ignition/
│   └── Deployment modules
│
└── README.md
```

The `experiments/` directory contains the scripts used to reproduce the experimental evaluation, including:

* decentralized BAROP training;
* adversarial attack experiments;
* baseline comparisons;
* cross-modality evaluation;
* cross-dataset evaluation;
* incentive analysis;
* reward allocation statistics;
* detection and performance metrics;
* generated experimental results and figures.

---

# Reproducibility

The main reproducibility scripts are located in:

```text
experiments/
```

The experimental pipeline evaluates BAROP under benign and adversarial settings and generates the metrics used for the empirical analysis.

The experiments cover:

1. **Original adversarial evaluation**
   Evaluation with malicious participants under the primary CICEVSE2024 setting.

2. **Matched baseline benchmark**
   Comparison with FedAvg, Median, Trimmed Mean, Krum, Multi-Krum, LocalOnly, and centralized XGBoost.

3. **Adversarial stress testing**
   Evaluation under model poisoning, label flipping, feature noise, free-riding, and targeted-backdoor attacks.

4. **Cross-modality evaluation**
   Evaluation using Power Consumption and HPC/Kernel Event telemetry.

5. **Cross-dataset generalization**
   Evaluation on selected classes from CICIoT2023.

6. **Incentive evaluation**
   Analysis of reward allocation, contribution quality, participant adoption, punishment, slashing, and deterrence.

---

# Test and Execution

## Solidity Tests

Smart contract tests are located in:

```text
test/
```

Run the complete test suite with:

```shell
npx hardhat test
```

To generate a gas usage report:

```shell
REPORT_GAS=true npx hardhat test
```

---

## Start a Local Blockchain

Start a local Hardhat node with:

```shell
npx hardhat node
```

---

## Deploy the Contracts

The contracts can be deployed using the Hardhat Ignition deployment modules.

For example:

```shell
npx hardhat ignition deploy ./ignition/modules/ModelRegistry.js
```

The deployment process should include the required BAROP components:

1. `RewardToken`;
2. `ModelRegistry`;
3. `IncentiveManager`.

---

## End-to-End Training Workflow

The end-to-end training workflow is implemented in:

```text
node_client/loop_incentive.js
```

The workflow coordinates:

1. local model training;
2. model checkpoint generation;
3. model provenance registration;
4. peer-model evaluation;
5. model selection;
6. local fine-tuning;
7. contribution-quality recording;
8. incentive processing.

Run the workflow according to the configuration provided in the `node_client/` and `experiments/` directories.

---

# Summary

BAROP provides a decentralized framework for collaborative intrusion detection in EV charging infrastructures.

Unlike approaches that use blockchain only as a passive logging layer, BAROP integrates blockchain into the learning and incentive workflow by providing:

* auditable model provenance;
* decentralized peer-to-peer model selection;
* validation-gated learning;
* adversary-resilient collaboration;
* off-chain model storage;
* incentive-compatible reward allocation;
* penalties and stake slashing for malicious behavior.

The experimental results demonstrate that BAROP can maintain strong intrusion detection performance under adversarial participation while preserving data locality and providing a transparent mechanism for model provenance and participant incentives.

The repository contains the smart contracts, end-to-end workflow, experimental scripts, and reproducibility materials required to study the BAROP framework.
