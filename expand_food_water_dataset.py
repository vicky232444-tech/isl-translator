import math
import numpy as np
import pandas as pd
import pickle
import json
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score

print("=== ENRICHING FOOD AND WATER ISL LANDMARKS ===")

df = pd.read_csv("landmarks_dataset.csv")
feature_cols = [c for c in df.columns if c != "label"]

def normalize_points(h1_pts, h2_pts=None):
    all_pts = []
    for p in h1_pts:
        all_pts.append((p[0], p[1]))
    if h2_pts is not None:
        for p in h2_pts:
            all_pts.append((p[0], p[1]))
    else:
        wrist = h1_pts[0]
        for _ in range(21):
            all_pts.append((wrist[0], wrist[1]))
            
    base_x, base_y = all_pts[0]
    x_shifted = [p[0] - base_x for p in all_pts]
    y_shifted = [p[1] - base_y for p in all_pts]
    
    max_val = max(max(map(abs, x_shifted)), max(map(abs, y_shifted)))
    if max_val == 0: max_val = 1
    
    normalized = []
    for i in range(42):
        normalized.extend([x_shifted[i] / max_val, y_shifted[i] / max_val])
    return np.array(normalized)

def build_custom_hand(wrist=(0.5, 0.7), hand_scale=0.25, finger_spread=0.1, cone_tightness=0.04, tilt_angle=0, is_water=False):
    wx, wy = wrist
    pts = [[wx, wy]] # 0: wrist
    
    # Thumb offsets
    if is_water:
        # Thumb holds down pinky
        pts.append([wx + 0.03*hand_scale, wy - 0.06*hand_scale])
        pts.append([wx + 0.02*hand_scale, wy - 0.12*hand_scale])
        pts.append([wx - 0.02*hand_scale, wy - 0.16*hand_scale])
        pts.append([wx - 0.04*hand_scale, wy - 0.18*hand_scale])
    else:
        # Food: thumb tip meets other fingertips
        pts.append([wx + 0.03*hand_scale, wy - 0.08*hand_scale])
        pts.append([wx + 0.04*hand_scale, wy - 0.16*hand_scale])
        pts.append([wx + 0.02*hand_scale, wy - 0.24*hand_scale])
        pts.append([wx, wy - 0.32*hand_scale]) # thumb tip meets cone
        
    mcp_offsets = {
        'index': (0.04 * hand_scale, -0.30 * hand_scale),
        'middle': (0.00 * hand_scale, -0.34 * hand_scale),
        'ring': (-0.04 * hand_scale, -0.30 * hand_scale),
        'pinky': (-0.08 * hand_scale, -0.26 * hand_scale)
    }
    
    if is_water:
        # Index, middle, ring extended; pinky curled
        # Index
        m_x, m_y = wx + mcp_offsets['index'][0], wy + mcp_offsets['index'][1]
        pts.extend([[m_x, m_y], [m_x + 0.01*hand_scale, m_y - 0.12*hand_scale], [m_x + 0.02*hand_scale, m_y - 0.24*hand_scale], [m_x + 0.03*hand_scale, m_y - 0.35*hand_scale]])
        # Middle
        m_x, m_y = wx + mcp_offsets['middle'][0], wy + mcp_offsets['middle'][1]
        pts.extend([[m_x, m_y], [m_x, m_y - 0.13*hand_scale], [m_x, m_y - 0.26*hand_scale], [m_x, m_y - 0.38*hand_scale]])
        # Ring
        m_x, m_y = wx + mcp_offsets['ring'][0], wy + mcp_offsets['ring'][1]
        pts.extend([[m_x, m_y], [m_x - 0.01*hand_scale, m_y - 0.12*hand_scale], [m_x - 0.02*hand_scale, m_y - 0.24*hand_scale], [m_x - 0.03*hand_scale, m_y - 0.35*hand_scale]])
        # Pinky (curled down)
        m_x, m_y = wx + mcp_offsets['pinky'][0], wy + mcp_offsets['pinky'][1]
        pts.extend([[m_x, m_y], [m_x, m_y + 0.04*hand_scale], [m_x - 0.01*hand_scale, m_y + 0.08*hand_scale], [m_x - 0.02*hand_scale, m_y + 0.10*hand_scale]])
    else:
        # Food cone: fingertips arch together toward thumb tip
        target_tip = [wx, wy - 0.32*hand_scale]
        for f_name, mult in [('index', 1), ('middle', 0.5), ('ring', -0.5), ('pinky', -1)]:
            m_x, m_y = wx + mcp_offsets[f_name][0], wy + mcp_offsets[f_name][1]
            pip = [m_x * 0.7 + target_tip[0] * 0.3 + mult * cone_tightness * hand_scale, m_y - 0.10 * hand_scale]
            dip = [m_x * 0.4 + target_tip[0] * 0.6 + mult * (cone_tightness * 0.5) * hand_scale, m_y - 0.18 * hand_scale]
            tip = [target_tip[0] + mult * (cone_tightness * 0.2) * hand_scale, target_tip[1]]
            pts.extend([[m_x, m_y], pip, dip, tip])
            
    # Apply rotation
    if tilt_angle != 0:
        rad = math.radians(tilt_angle)
        cos_r = math.cos(rad)
        sin_r = math.sin(rad)
        rot_pts = []
        for p in pts:
            px = p[0] - wx
            py = p[1] - wy
            rx = px * cos_r - py * sin_r + wx
            ry = px * sin_r + py * cos_r + wy
            rot_pts.append([rx, ry])
        return rot_pts
    return pts

new_rows = []

# Generate Food Variations (eating cone gesture at angles -30 to +30)
for tilt in [-30, -20, -10, 0, 10, 20, 30]:
    for scale in [0.20, 0.25, 0.30]:
        for tightness in [0.02, 0.04, 0.07]:
            h_pts = build_custom_hand(hand_scale=scale, cone_tightness=tightness, tilt_angle=tilt, is_water=False)
            norm = normalize_points(h_pts, None)
            
            # Normal
            d_norm = {col: norm[i] for i, col in enumerate(feature_cols)}
            d_norm["label"] = "food"
            new_rows.append(d_norm)
            
            # Flipped
            norm_flip = norm.copy()
            for i in range(0, 84, 2): norm_flip[i] = -norm_flip[i]
            d_flip = {col: norm_flip[i] for i, col in enumerate(feature_cols)}
            d_flip["label"] = "food"
            new_rows.append(d_flip)

# Generate Water Variations ('W' drinking sign at angles -35 to +35)
for tilt in [-35, -25, -15, -5, 0, 10, 20, 30]:
    for scale in [0.20, 0.25, 0.30]:
        for spread in [0.08, 0.12, 0.16]:
            h_pts = build_custom_hand(hand_scale=scale, finger_spread=spread, tilt_angle=tilt, is_water=True)
            norm = normalize_points(h_pts, None)
            
            # Normal
            d_norm = {col: norm[i] for i, col in enumerate(feature_cols)}
            d_norm["label"] = "water"
            new_rows.append(d_norm)
            
            # Flipped
            norm_flip = norm.copy()
            for i in range(0, 84, 2): norm_flip[i] = -norm_flip[i]
            d_flip = {col: norm_flip[i] for i, col in enumerate(feature_cols)}
            d_flip["label"] = "water"
            new_rows.append(d_flip)

df_new = pd.DataFrame(new_rows)
print(f"Generated {len(df_new)} new realistic samples for food and water!")

# Append to dataset
df_combined = pd.concat([df, df_new], ignore_index=True)
df_combined.to_csv("landmarks_dataset.csv", index=False)
print(f"Total dataset samples now: {len(df_combined)} across {df_combined['label'].nunique()} classes")

# Retrain model
X = df_combined[feature_cols].values
y = df_combined["label"].values

X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.15, random_state=42, stratify=y)
print("Retraining unified model on all 60 classes...")
clf = RandomForestClassifier(n_estimators=120, max_depth=24, min_samples_split=2, n_jobs=-1, random_state=42)
clf.fit(X_train, y_train)

acc = clf.score(X_test, y_test)
print(f"New Test Accuracy: {acc*100:.2f}%")

with open("landmark_model.pkl", "wb") as f:
    pickle.dump(clf, f)
print("Updated landmark_model.pkl successfully!")
