# python/warmstart_finetune.py
import sys, json, os
import xgboost as xgb
import numpy as np
from sklearn.datasets import make_classification
from sklearn.model_selection import train_test_split

base_model_path = sys.argv[1]

seed = 42 
X, y = make_classification(
            n_samples=20000, n_features=30, n_informative=15, n_redundant=5,
            n_classes=5, random_state=seed
        )
X_train, X_val, y_train, y_val = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)

dtrain = xgb.DMatrix(X_train, label=y_train)
dval = xgb.DMatrix(X_val, label=y_val)


params = {
        "objective": "multi:softprob",
        "num_class": 5,
        "eta": 0.05,
        "max_depth": 8,
        "subsample": 0.9,
        "eval_metric": "mlogloss",
        "tree_method": "hist",
        "gamma": 1.0,
        "lambda": 3.0,
        "min_child_weight": 5
}
num_boost_round = 100
early_stopping_rounds = 50


bst = xgb.train(params, dtrain, num_boost_round=num_boost_round, evals=[(dval, 'val')], early_stopping_rounds=early_stopping_rounds, xgb_model=base_model_path)

out_path = os.path.abspath("data/tmp_models/fine_tuned.model")
bst.save_model(out_path)
print(json.dumps({"out_path": out_path}))
