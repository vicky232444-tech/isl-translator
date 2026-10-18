import pandas as pd
import numpy as np
import pickle
import json
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score

print("Loading landmarks_dataset.csv...")
df = pd.read_csv("landmarks_dataset.csv")
num_classes = df["label"].nunique()
print(f"Original samples: {len(df)} across {num_classes} classes")

# Identify word classes (label length > 1)
word_classes = [c for c in df["label"].unique() if len(str(c)) > 1]
print(f"Found {len(word_classes)} word classes: {word_classes}")

feature_cols = [c for c in df.columns if c != "label"]
x_cols = [c for c in feature_cols if "_x" in c]

# Generate horizontally flipped variants for all words
flipped_rows = []
for w in word_classes:
    w_df = df[df["label"] == w]
    f_df = w_df.copy()
    f_df[x_cols] = -f_df[x_cols]
    flipped_rows.append(f_df)

df_combined = pd.concat([df] + flipped_rows, ignore_index=True)
print(f"Total samples with ambidextrous words: {len(df_combined)}")

# Also add subtle jitter/scale variations to guarantee real-world hand robustness
augmented_extra = []
for w in word_classes:
    w_df = df_combined[df_combined["label"] == w]
    sample_sub = w_df.sample(min(80, len(w_df)), random_state=42)
    for _, row in sample_sub.iterrows():
        vals = row[feature_cols].values.astype(np.float32)
        # Apply slight knuckle noise
        noise = np.random.normal(0, 0.012, size=vals.shape)
        # Keep wrists (index 0, 1, 42, 43) anchored
        noise[0] = 0; noise[1] = 0; noise[42] = 0; noise[43] = 0
        new_vals = vals + noise
        max_v = np.max(np.abs(new_vals))
        if max_v > 0:
            new_vals /= max_v
        row_dict = {col: new_vals[i] for i, col in enumerate(feature_cols)}
        row_dict["label"] = w
        augmented_extra.append(row_dict)

if augmented_extra:
    df_extra = pd.DataFrame(augmented_extra)
    df_combined = pd.concat([df_combined, df_extra], ignore_index=True)

print(f"Total samples after robustness augmentation: {len(df_combined)}")

# Save updated dataset
df_combined.to_csv("landmarks_dataset.csv", index=False)
print("Saved updated landmarks_dataset.csv")

# Train unified Random Forest
X = df_combined[feature_cols].values
y = df_combined["label"].values

X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.15, random_state=42, stratify=y)
print("Training Random Forest classifier (120 trees, depth 24)...")
clf = RandomForestClassifier(n_estimators=120, max_depth=24, min_samples_split=2, n_jobs=-1, random_state=42)
clf.fit(X_train, y_train)

y_pred = clf.predict(X_test)
acc = accuracy_score(y_test, y_pred)
print(f"Unified Model Test Accuracy: {acc*100:.2f}%")

# Verify accuracy on both normal and flipped words
for test_name, flip_mult in [("NORMAL WORDS", 1.0), ("MIRRORED / OPPOSITE HAND WORDS", -1.0)]:
    w_df = df[df["label"].isin(word_classes)]
    X_w = w_df[feature_cols].values.copy()
    if flip_mult < 0:
        for i in range(0, 84, 2):
            X_w[:, i] = -X_w[:, i]
    y_w = w_df["label"].values
    w_acc = (clf.predict(X_w) == y_w).mean()
    print(f"{test_name} ACCURACY: {w_acc*100:.2f}%")

# Save model and labels
with open("landmark_model.pkl", "wb") as f:
    pickle.dump(clf, f)
print("Saved model to landmark_model.pkl")

labels = sorted(df_combined["label"].unique().tolist())
mapping = {str(i): lbl for i, lbl in enumerate(labels)}
with open("landmark_labels.json", "w") as f:
    json.dump({"labels": list(labels), "mapping": mapping}, f)
print(f"Saved {len(labels)} classes to landmark_labels.json")
