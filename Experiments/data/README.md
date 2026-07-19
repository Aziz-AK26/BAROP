# Data

The datasets used by BAROP are maintained by the Canadian Institute for Cybersecurity and are not included in this repository.

## CICEVSE2024

Official page: https://www.unb.ca/cic/datasets/evse-dataset-2024.html

Place the network-traffic master CSV at `data/CICEVSE2024/EVSE_Dataset.csv`. The path can be changed in the notebook configuration cell. The file must contain a target column named `Label` or `Attack`, matched case-insensitively.

Please cite the dataset and its associated publication according to the instructions on the official page.

## CICIoT2023

Official page: https://www.unb.ca/cic/datasets/iotdataset-2023.html

CICIoT2023 is used in a separate generalization experiment described in the manuscript. It is not required for the primary CICEVSE2024 notebook included here.

## Integrity

Record the downloaded archive name, date, and SHA-256 checksum locally. Do not commit the original datasets or locally modified copies to this repository.
