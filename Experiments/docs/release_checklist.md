# Release checklist

- Confirm the repository URL and update `CITATION.cff` when available.
- Confirm the license and final contributor list.
- Keep the original datasets outside the repository.
- Run the smoke profile in a clean environment.
- Validate the complete experiment matrix.
- Confirm that aggregation creates `MERGE_COMPLETE.json`.
- Compare regenerated compact tables with `results/reference/`.
- Verify the checksums in `logs/manifest.csv`.
- Remove credentials, private paths, temporary files, and local outputs.
- Create a tagged release and archive it with a persistent identifier when required.
