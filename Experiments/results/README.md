# Results

The notebook writes newly generated outputs to `outputs/cicevse2024_network/`. This directory is ignored by Git because complete experiment logs and model artifacts can be large.

Compact tables from the reference execution are included in `results/reference/`. Cleaned execution logs are provided separately in `logs/`.

A successful full run produces:

- per-configuration metrics and resume markers under `outputs/cicevse2024_network/shards/`
- validated combined logs and manuscript tables under `outputs/cicevse2024_network/merged/combined/`
- incentive sensitivity and ablation results under `outputs/cicevse2024_network/analysis/`

The aggregation stage creates `MERGE_COMPLETE.json` only after checking the expected experiment matrix, duplicate configurations, required files, and shared-seed consistency.
