# python/eval_model.py
import sys, json
import xgboost as xgb
import numpy as np
from sklearn.metrics import f1_score
from sklearn.datasets import make_classification
from sklearn.model_selection import train_test_split

# usage: python eval_model.py <model_path>
model_path = sys.argv[1]

# load same demo data; in real use the node's private validation set is used
X, y = make_classification(
            n_samples=20000, n_features=30, n_informative=15, n_redundant=5,
            n_classes=5, random_state=42
        )
_, X_val, _, y_val = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)

bst = xgb.Booster()
bst.load_model(model_path)
dval = xgb.DMatrix(X_val)

# Predict probabilities
pred = bst.predict(dval)

# Convert to class labels
pred_label = np.argmax(pred, axis=1)

# Compute macro F1
phi = f1_score(y_val, pred_label, average='macro')
from sklearn.metrics import classification_report, accuracy_score, confusion_matrix

print("Accuracy:", accuracy_score(y_val, pred_label))
print(classification_report(y_val, pred_label, digits=3))
print("Confusion Matrix:\n", confusion_matrix(y_val, pred_label))


print(json.dumps({"phi": float(phi)}))
