# BAROP Reproducibility

This repository provides the implementation, experiment configuration, reference logs, and analysis outputs for BAROP: A Blockchain-Auditable and Adversary-Resilient On-Chain Peer-to-Peer Learning Framework for EV Charging Intrusion Detection.

The main notebook reproduces the CICEVSE2024 network-traffic workflow, including benign and adversarial experiments, result aggregation, incentive-parameter sensitivity, and blockchain-lineage and incentive ablations.

## Repository contents

- `barop_reproducibility.ipynb`: complete experiment and analysis workflow
- `configs/experiment_matrix.csv`: experiment configurations used in the reported study
- `data/README.md`: dataset download and placement instructions
- `logs/`: cleaned reference execution logs and compact result summaries
- `results/reference/`: manuscript-oriented tables generated from the reference run
- `requirements.txt`: Python dependencies
- `environment.yml`: Conda environment
- `CITATION.cff`: software and manuscript citation metadata

## Requirements

Python 3.10 or newer is recommended. A CUDA-capable GPU is strongly recommended for the full experiment but is not required for the post-processing analyses.

Create a virtual environment and install the dependencies:

    python -m venv .venv
    source .venv/bin/activate
    pip install --upgrade pip
    pip install -r requirements.txt

On Windows, activate the environment with `.venv\Scripts\activate`.

A Conda environment can be created with:

    conda env create -f environment.yml
    conda activate barop-reproducibility

## Dataset

The datasets are not redistributed. Download CICEVSE2024 from the Canadian Institute for Cybersecurity and place the network-traffic CSV at `data/CICEVSE2024/EVSE_Dataset.csv`.

Official dataset page: https://www.unb.ca/cic/datasets/evse-dataset-2024.html

The expected target column is `Label` or `Attack`, matched case-insensitively. Additional details are provided in `data/README.md`.

## Running the notebook

Open `barop_reproducibility.ipynb` and edit the configuration cell before execution.

For a quick environment check:

    EXPERIMENT_PROFILE = "smoke"
    RUN_EXPERIMENTS = True
    SHARD_COUNT = 1
    SHARD_INDEX = 0

For the complete experiment in one process:

    EXPERIMENT_PROFILE = "full"
    RUN_EXPERIMENTS = True
    SHARD_COUNT = 1
    SHARD_INDEX = 0

For parallel execution, run the same notebook in multiple environments with a shared output directory. Set `SHARD_COUNT` to the total number of execution partitions and assign a distinct `SHARD_INDEX` to each process. Configuration assignment is deterministic.

After all configurations are complete, disable training and enable aggregation and analysis:

    RUN_EXPERIMENTS = False
    RUN_MERGE = True
    RUN_INCENTIVE_SENSITIVITY = True
    RUN_POSTHOC_ABLATION = True

The optional EVM replay is disabled by default and requires the additional blockchain dependencies listed in `requirements.txt`.

## Experiment configuration

The reference experiment uses five random seeds, 100 peers, five collaborative rounds, class-wise Dirichlet partitioning with concentration 0.3, and a private-validation fraction of 0.2. The adversarial evaluation includes model poisoning, label flipping, feature-noise poisoning, free-riding, and targeted-backdoor injection with a 0.3 malicious-peer ratio.

The complete configuration matrix is stored in `configs/experiment_matrix.csv` and is loaded directly by the notebook.

## Reference execution logs

The `logs/` directory contains cleaned logs from the reference execution. Large duplicate formats and model artifacts are excluded. The logs contain derived metrics, checkpoint metadata, candidate evaluations, reward and penalty records, blockchain transaction intents, storage timings, and training curves. They do not contain raw CICEVSE2024 samples.

The included logs can be used to rerun the incentive sensitivity and post-hoc ablation sections without repeating model training. See `logs/README.md` for file descriptions and integrity checksums.

## Generated outputs

New executions are written under `outputs/cicevse2024_network/`:

- `shards/`: per-configuration outputs and resume markers
- `merged/combined/`: validated combined logs and result tables
- `analysis/`: incentive sensitivity and post-hoc ablation outputs

The `outputs/` directory is ignored by Git because a complete rerun may produce large intermediate artifacts.

## Reproducibility notes

- The global test set is separated before peer partitioning and reinforcement.
- Preprocessing is fitted on training data only.
- Reinforced samples are added only to the training pool.
- Private validation data remain local to each peer.
- Blockchain records provide provenance and integrity metadata but do not certify semantic model quality.
- Local CID and hash timings represent local integrity operations, not distributed IPFS latency.
- The slashing sensitivity experiment concerns objectively verifiable protocol violations.

## License and citation

The code is released under the MIT License. The datasets remain subject to the terms and citation requirements of their original providers. Citation metadata are available in `CITATION.cff`.
