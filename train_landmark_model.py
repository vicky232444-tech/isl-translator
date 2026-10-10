"""
Step 2: Train a Random Forest classifier on the extracted hand landmarks.
This model will be much more accurate on live webcam because it uses
hand shape geometry, not raw pixels.
"""
import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, accuracy_score
import pickle
import json

print("Loading landmarks dataset...")
df = pd.read_csv("landmarks_dataset.csv")

print(f"Total samples: {len(df)}")
print(f"Classes: {sorted(df['label'].unique())}")
print(f"Samples per class:")
print(df['label'].value_counts().sort_index())

# Features and labels
X = df.drop("label", axis=1).values
y = df["label"].values

# Split
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)

print(f"\nTraining samples: {len(X_train)}")
print(f"Test samples: {len(X_test)}")

# Train Random Forest
print("\nTraining Random Forest classifier...")
clf = RandomForestClassifier(n_estimators=200, max_depth=30, random_state=42, n_jobs=-1)
clf.fit(X_train, y_train)

# Evaluate
y_pred = clf.predict(X_test)
acc = accuracy_score(y_test, y_pred)
print(f"\n{'='*50}")
print(f"Test Accuracy: {acc:.4f} ({acc*100:.2f}%)")
print(f"{'='*50}")
print("\nClassification Report:")
print(classification_report(y_test, y_pred))

# Save model
with open("landmark_model.pkl", "wb") as f:
    pickle.dump(clf, f)
print("Model saved to landmark_model.pkl")

# Save class labels
labels = sorted(df['label'].unique())
labels_map = {i: label for i, label in enumerate(labels)}
with open("landmark_labels.json", "w") as f:
    json.dump({"labels": labels, "mapping": labels_map}, f)
print("Labels saved to landmark_labels.json")
