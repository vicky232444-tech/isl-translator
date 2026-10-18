import os
import cv2
import csv
import json
import pickle
import numpy as np
import pandas as pd
from concurrent.futures import ProcessPoolExecutor, as_completed
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score

import sys

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

KAGGLE_DIR = "kaggle_isl_dataset/Indian"
EXISTING_DATASET = "landmarks_dataset.csv"
MODEL_OUTPUT = "landmark_model.pkl"
LABELS_OUTPUT = "landmark_labels.json"

def normalize_two_hands(hand1, hand2=None):
    all_points = []
    for lm in hand1.landmark:
        all_points.append((lm.x, lm.y))
    if hand2:
        for lm in hand2.landmark:
            all_points.append((lm.x, lm.y))
    else:
        wrist = hand1.landmark[0]
        for _ in range(21):
            all_points.append((wrist.x, wrist.y))
            
    base_x, base_y = all_points[0]
    x_shifted = [p[0] - base_x for p in all_points]
    y_shifted = [p[1] - base_y for p in all_points]
    
    max_val = max(max(map(abs, x_shifted)), max(map(abs, y_shifted)))
    if max_val == 0: max_val = 1
    
    normalized = []
    for i in range(42):
        normalized.extend([x_shifted[i] / max_val, y_shifted[i] / max_val])
    return normalized

def get_mp_hands():
    import mediapipe as mp
    try:
        from mediapipe.python.solutions import hands as mp_hands
        return mp_hands
    except Exception:
        try:
            return mp.solutions.hands
        except Exception:
            return getattr(getattr(mp, 'solutions', None), 'hands', None)

def process_digit_folder(digit_folder):
    mp_hands = get_mp_hands()
    if mp_hands is None:
        print("Error: Could not import mediapipe hands!", flush=True)
        return []
    hands = mp_hands.Hands(static_image_mode=True, max_num_hands=2, min_detection_confidence=0.45)
    
    folder_path = os.path.join(KAGGLE_DIR, digit_folder)
    if not os.path.isdir(folder_path): return []
    
    rows = []
    count = 0
    img_files = sorted(os.listdir(folder_path))
    # Sample 150 diverse images
    step = max(1, len(img_files) // 180)
    sampled = img_files[::step][:160]
    
    for img_file in sampled:
        if count >= 130: break
        if not img_file.lower().endswith(('.jpg', '.jpeg', '.png')): continue
        
        img_path = os.path.join(folder_path, img_file)
        img = cv2.imread(img_path)
        if img is None: continue
        
        img_rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
        result = hands.process(img_rgb)
        
        if result.multi_hand_landmarks:
            detected_hands = result.multi_hand_landmarks
            detected_hands = sorted(detected_hands, key=lambda h: h.landmark[0].x)
            
            h1 = detected_hands[0]
            h2 = detected_hands[1] if len(detected_hands) > 1 else None
            
            norm_lm = normalize_two_hands(h1, h2)
            norm_lm.append(str(digit_folder))
            rows.append(norm_lm)
            count += 1
            
    hands.close()
    print(f"Extracted {len(rows)} landmarks for digit '{digit_folder}'", flush=True)
    return rows

def run_integration():
    print("=" * 60)
    print("🚀 EXTRACTING LANDMARKS FOR DIGITS 1-9 FROM KAGGLE DATASET")
    print("=" * 60)
    
    digits = [str(d) for d in range(1, 10)]
    new_rows = []
    
    with ProcessPoolExecutor() as executor:
        futures = {executor.submit(process_digit_folder, d): d for d in digits}
        for future in as_completed(futures):
            try:
                res = future.result()
                new_rows.extend(res)
            except Exception as e:
                print(f"Error processing folder: {e}")
                
    print(f"\nExtracted total {len(new_rows)} digit landmark samples!")
    
    # Load existing landmarks
    df_existing = pd.read_csv(EXISTING_DATASET)
    print(f"Existing dataset: {len(df_existing)} samples across {df_existing['label'].nunique()} classes")
    
    feature_cols = [c for c in df_existing.columns if c != "label"]
    
    # Convert new rows to DataFrame
    new_df_data = []
    for r in new_rows:
        row_dict = {feature_cols[i]: r[i] for i in range(len(feature_cols))}
        row_dict["label"] = r[-1]
        new_df_data.append(row_dict)
    
    df_digits = pd.DataFrame(new_df_data)
    
    # Remove old digit entries if any
    df_filtered = df_existing[~df_existing["label"].isin(digits)]
    
    # Merge
    df_combined = pd.concat([df_filtered, df_digits], ignore_index=True)
    print(f"\nCombined dataset: {len(df_combined)} samples across {df_combined['label'].nunique()} classes:")
    sorted_classes = sorted(df_combined['label'].unique(), key=lambda x: (x.isdigit(), x))
    print(sorted_classes)
    
    # Save updated CSV
    df_combined.to_csv(EXISTING_DATASET, index=False)
    print(f"Updated {EXISTING_DATASET} successfully.")
    
    # Train high-accuracy classifier
    print("\n🧠 Training Random Forest Classifier on all 59 classes (A-Z, 1-9, Daily Words)...")
    X = df_combined[feature_cols].values
    y = df_combined["label"].values
    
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
    print(f"\n{'='*60}")
    print(f"✅ Unified 59-Class Model Test Accuracy: {acc:.4f} ({acc*100:.2f}%)")
    print(f"{'='*60}")
    
    # Save model and labels
    with open(MODEL_OUTPUT, "wb") as f:
        pickle.dump(clf, f)
    print(f"Saved model to {MODEL_OUTPUT}")
    
    labels_list = sorted(list(df_combined['label'].unique()))
    labels_map = {str(i): l for i, l in enumerate(labels_list)}
    with open(LABELS_OUTPUT, "w") as f:
        json.dump({"labels": labels_list, "mapping": labels_map}, f, indent=2)
    print(f"Saved {len(labels_list)} labels to {LABELS_OUTPUT}")

if __name__ == '__main__':
    run_integration()
