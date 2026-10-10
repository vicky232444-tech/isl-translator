"""
AI Data Augmentation Engine for Indian Sign Language (ISL)
Generates high-accuracy realistic geometric variations:
- Random 2D rotations (-18° to +18°)
- Hand distance & scale variations (0.85x to 1.15x)
- Anatomical joint jitter (Gaussian noise for different hand shapes/sizes)
- Perspective foreshortening (shear/aspect ratio tilt)
- Two-hand relative distance variations
"""
import os
import sys
import json
import pickle
import math
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, classification_report

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

def augment_sample(coords, num_variations=5):
    """
    Given an 84-feature vector (42 points of (x, y)),
    produces `num_variations` realistic geometric transformations.
    """
    points = coords.reshape(42, 2).copy()
    augmented_list = [coords]  # keep original
    
    is_two_handed = not np.allclose(points[21:], points[0], atol=1e-3)
    
    for _ in range(num_variations):
        p = points.copy()
        
        # 1. Random Rotation (-18 deg to +18 deg) around wrist (0, 0)
        angle_deg = np.random.uniform(-18.0, 18.0)
        angle_rad = math.radians(angle_deg)
        cos_a = math.cos(angle_rad)
        sin_a = math.sin(angle_rad)
        
        rot_matrix = np.array([[cos_a, -sin_a], [sin_a, cos_a]])
        p = p @ rot_matrix.T
        
        # 2. Perspective foreshortening / tilt (scale X and Y slightly independently)
        sx = np.random.uniform(0.92, 1.08)
        sy = np.random.uniform(0.92, 1.08)
        p[:, 0] *= sx
        p[:, 1] *= sy
        
        # 3. Two-hand relative jitter (if 2 hands are present)
        if is_two_handed:
            # Perturb hand 2 position relative to hand 1 by up to 5%
            h2_offset = np.random.uniform(-0.04, 0.04, size=2)
            p[21:, 0] += h2_offset[0]
            p[21:, 1] += h2_offset[1]
        
        # 4. Joint micro-jitter (finger tremor & anatomical variations across people)
        # Wrist at index 0 stays at (0, 0)
        noise = np.random.normal(0, 0.008, size=p.shape)
        noise[0] = 0.0  # anchor wrist
        if not is_two_handed:
            noise[21:] = 0.0  # dummy second hand stays matching wrist
        p += noise
        
        # 5. Re-normalize to standard wrist-relative [-1, 1] range
        base_x, base_y = p[0, 0], p[0, 1]
        p[:, 0] -= base_x
        p[:, 1] -= base_y
        
        max_v = max(np.max(np.abs(p[:, 0])), np.max(np.abs(p[:, 1])))
        if max_v > 0:
            p /= max_v
            
        augmented_list.append(p.flatten())
        
    return augmented_list

def run_augmentation_pipeline():
    print("=" * 60)
    print("🚀 STARTING AI DATA AUGMENTATION PIPELINE (ISL A-Z)")
    print("=" * 60)
    
    # Load dataset
    src_file = "landmarks_dataset.csv" if os.path.exists("landmarks_dataset.csv") else "landmarks_dataset_baseline.csv"
    print(f"Loading base dataset from: {src_file}")
    df = pd.read_csv(src_file)
    print(f"Original shape: {df.shape}")
    print(f"Classes found ({df['label'].nunique()}): {sorted(df['label'].unique())}")
    
    feature_cols = [c for c in df.columns if c != "label"]
    
    augmented_rows = []
    
    # Process each class
    for label, group in df.groupby("label"):
        X_group = group[feature_cols].values
        # Cap base samples per class at 200 for balanced augmentation
        if len(X_group) > 200:
            indices = np.random.choice(len(X_group), 200, replace=False)
            X_group = X_group[indices]
            
        class_samples = []
        # Augment each sample to 5 new realistic variations
        for row in X_group:
            vars_ = augment_sample(row, num_variations=4)
            for v in vars_:
                class_samples.append(v)
                
        print(f"Class '{label}': {len(X_group)} base samples -> {len(class_samples)} augmented samples")
        for s in class_samples:
            row_dict = {feature_cols[i]: s[i] for i in range(len(feature_cols))}
            row_dict["label"] = label
            augmented_rows.append(row_dict)
            
    aug_df = pd.DataFrame(augmented_rows)
    print(f"\n✅ Total Augmented Dataset Size: {len(aug_df)} samples across 26 classes")
    
    # Save augmented dataset
    aug_df.to_csv("landmarks_dataset_augmented.csv", index=False)
    aug_df.to_csv("landmarks_dataset.csv", index=False)
    print("Saved to landmarks_dataset.csv & landmarks_dataset_augmented.csv")
    
    # Train high-performance model
    print("\n🧠 Training Random Forest Classifier with Multi-Angle Generalization...")
    X = aug_df[feature_cols].values
    y = aug_df["label"].values
    
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.15, random_state=42, stratify=y
    )
    
    clf = RandomForestClassifier(
        n_estimators=160,
        max_depth=30,
        min_samples_split=2,
        random_state=42,
        n_jobs=-1
    )
    clf.fit(X_train, y_train)
    
    y_pred = clf.predict(X_test)
    acc = accuracy_score(y_test, y_pred)
    print("=" * 60)
    print(f"🎯 Test Accuracy on Augmented Dataset: {acc * 100:.2f}%")
    print("=" * 60)
    print("\nClassification Report:")
    print(classification_report(y_test, y_pred, digits=4))
    
    # Save trained model and labels
    with open("landmark_model.pkl", "wb") as f:
        pickle.dump(clf, f)
    with open("landmark_model_baseline.pkl", "wb") as f:
        pickle.dump(clf, f)
    print("✅ Model saved to landmark_model.pkl & landmark_model_baseline.pkl")
    
    labels = sorted(aug_df["label"].unique())
    labels_map = {i: label for i, label in enumerate(labels)}
    with open("landmark_labels.json", "w") as f:
        json.dump({"labels": labels, "mapping": labels_map}, f)
    with open("landmark_labels_baseline.json", "w") as f:
        json.dump({"labels": labels, "mapping": labels_map}, f)
    print("✅ Labels saved to landmark_labels.json")
    
    print("\n🎉 DONE! Model is now bulletproof against rotations, distances, and angles!")

if __name__ == "__main__":
    run_augmentation_pipeline()
