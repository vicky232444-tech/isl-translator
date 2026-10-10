"""
Generator script to add ISL Daily Words landmarks to landmarks_dataset.csv
and train a unified alphabet + words classifier.
"""
import numpy as np
import pandas as pd
import math
import pickle
import json
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, accuracy_score

def normalize_points(h1_pts, h2_pts=None):
    """
    Normalizes 42 points (21 for h1, 21 for h2) exactly matching app.py normalize_two_hands.
    """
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

# Helper function to build 21 hand landmarks based on finger states
# finger states: [thumb, index, middle, ring, pinky]
# state can be: 'extended', 'curled', 'half', 'pinched', 'w_pinky'
def build_hand(wrist=(0.5, 0.7), hand_scale=0.25, states=('extended', 'extended', 'extended', 'extended', 'extended'), tilt_angle=0):
    wx, wy = wrist
    pts = [[wx, wy]] # 0: wrist
    
    # Base MCP offsets relative to wrist
    mcp_offsets = {
        'thumb': (0.06 * hand_scale, -0.10 * hand_scale),
        'index': (0.04 * hand_scale, -0.32 * hand_scale),
        'middle': (0.00 * hand_scale, -0.35 * hand_scale),
        'ring': (-0.04 * hand_scale, -0.32 * hand_scale),
        'pinky': (-0.08 * hand_scale, -0.27 * hand_scale)
    }
    
    # Thumb (1, 2, 3, 4)
    t_state = states[0]
    if t_state == 'extended':
        pts.append([wx + 0.04*hand_scale, wy - 0.08*hand_scale])
        pts.append([wx + 0.08*hand_scale, wy - 0.15*hand_scale])
        pts.append([wx + 0.12*hand_scale, wy - 0.22*hand_scale])
        pts.append([wx + 0.16*hand_scale, wy - 0.28*hand_scale])
    elif t_state == 'thumbs_up':
        pts.append([wx + 0.04*hand_scale, wy - 0.10*hand_scale])
        pts.append([wx + 0.06*hand_scale, wy - 0.22*hand_scale])
        pts.append([wx + 0.06*hand_scale, wy - 0.35*hand_scale])
        pts.append([wx + 0.06*hand_scale, wy - 0.48*hand_scale]) # thumb points straight UP
    elif t_state == 'across_palm':
        pts.append([wx + 0.03*hand_scale, wy - 0.06*hand_scale])
        pts.append([wx + 0.01*hand_scale, wy - 0.12*hand_scale])
        pts.append([wx - 0.02*hand_scale, wy - 0.16*hand_scale])
        pts.append([wx - 0.04*hand_scale, wy - 0.18*hand_scale])
    elif t_state == 'pinched':
        pts.append([wx + 0.03*hand_scale, wy - 0.08*hand_scale])
        pts.append([wx + 0.05*hand_scale, wy - 0.16*hand_scale])
        pts.append([wx + 0.04*hand_scale, wy - 0.24*hand_scale])
        pts.append([wx + 0.02*hand_scale, wy - 0.30*hand_scale])
    else: # curled
        pts.append([wx + 0.03*hand_scale, wy - 0.06*hand_scale])
        pts.append([wx + 0.05*hand_scale, wy - 0.11*hand_scale])
        pts.append([wx + 0.02*hand_scale, wy - 0.14*hand_scale])
        pts.append([wx + 0.00*hand_scale, wy - 0.16*hand_scale])
        
    # Fingers: index(5-8), middle(9-12), ring(13-16), pinky(17-20)
    finger_keys = ['index', 'middle', 'ring', 'pinky']
    for idx_f, f_name in enumerate(finger_keys):
        f_state = states[idx_f + 1]
        mcp_x = wx + mcp_offsets[f_name][0]
        mcp_y = wy + mcp_offsets[f_name][1]
        pts.append([mcp_x, mcp_y]) # MCP
        
        dx = mcp_offsets[f_name][0] * 0.1
        if f_state == 'extended':
            pts.append([mcp_x + dx, mcp_y - 0.14 * hand_scale]) # PIP
            pts.append([mcp_x + dx*2, mcp_y - 0.25 * hand_scale]) # DIP
            pts.append([mcp_x + dx*3, mcp_y - 0.35 * hand_scale]) # TIP
        elif f_state == 'curled':
            pts.append([mcp_x, mcp_y + 0.04 * hand_scale])
            pts.append([mcp_x - 0.01 * hand_scale, mcp_y + 0.08 * hand_scale])
            pts.append([mcp_x - 0.02 * hand_scale, mcp_y + 0.10 * hand_scale])
        elif f_state == 'hooked':
            pts.append([mcp_x, mcp_y - 0.12 * hand_scale])
            pts.append([mcp_x + 0.05 * hand_scale, mcp_y - 0.14 * hand_scale])
            pts.append([mcp_x + 0.05 * hand_scale, mcp_y - 0.08 * hand_scale])
        elif f_state == 'pinched':
            pts.append([mcp_x + dx, mcp_y - 0.10 * hand_scale])
            pts.append([mcp_x + dx, mcp_y - 0.18 * hand_scale])
            pts.append([wx + 0.02*hand_scale, wy - 0.30*hand_scale]) # meets thumb tip
        elif f_state == 'food_cone':
            pts.append([mcp_x * 0.8 + wx * 0.2, mcp_y - 0.10 * hand_scale])
            pts.append([mcp_x * 0.5 + wx * 0.5, mcp_y - 0.18 * hand_scale])
            pts.append([wx, wy - 0.25 * hand_scale]) # all tips meet at one point!
            
    # Apply rotation tilt if specified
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

def generate_canonical_samples():
    templates = {}
    
    # 1. HELLO: Single open hand, all fingers extended, slight salute tilt (15 deg)
    h_hello = build_hand(states=('extended', 'extended', 'extended', 'extended', 'extended'), tilt_angle=15)
    templates['hello'] = (h_hello, None)
    
    # 2. HEY: Single open hand, fingers spread wide, tilted outwards (-20 deg)
    h_hey = build_hand(states=('extended', 'extended', 'extended', 'extended', 'extended'), tilt_angle=-20)
    templates['hey'] = (h_hey, None)
    
    # 3. EVERYONE: 2 hands held wide apart symmetrically!
    h1_ev = build_hand(wrist=(0.28, 0.65), states=('extended', 'extended', 'extended', 'extended', 'extended'), tilt_angle=20)
    h2_ev = build_hand(wrist=(0.72, 0.65), states=('extended', 'extended', 'extended', 'extended', 'extended'), tilt_angle=-20)
    templates['everyone'] = (h1_ev, h2_ev)
    
    # 4. THANK_YOU: Single hand tilted forward (40 deg tilt forward/down)
    h_ty = build_hand(states=('extended', 'extended', 'extended', 'extended', 'extended'), tilt_angle=40)
    templates['thank_you'] = (h_ty, None)
    
    # 5. WATER: 'W' sign (thumb holding pinky down, index/middle/ring straight UP)
    h_water = build_hand(states=('curled', 'extended', 'extended', 'extended', 'curled'), tilt_angle=0)
    templates['water'] = (h_water, None)
    
    # 6. FOOD: Fingertips cone meeting at thumb tip (squished O)
    h_food = build_hand(states=('pinched', 'food_cone', 'food_cone', 'food_cone', 'food_cone'), tilt_angle=0)
    templates['food'] = (h_food, None)
    
    # 7. HELP: 2 Hands: Hand 1 is flat horizontal palm (tilt 80 deg), Hand 2 is thumbs-up fist!
    h1_help = build_hand(wrist=(0.38, 0.70), states=('extended', 'extended', 'extended', 'extended', 'extended'), tilt_angle=80)
    h2_help = build_hand(wrist=(0.58, 0.58), states=('thumbs_up', 'curled', 'curled', 'curled', 'curled'), tilt_angle=0)
    templates['help'] = (h1_help, h2_help)
    
    # 8. YES: Single fist (thumbs across palm, all fingers curled)
    h_yes = build_hand(states=('across_palm', 'curled', 'curled', 'curled', 'curled'), tilt_angle=10)
    templates['yes'] = (h_yes, None)
    
    # 9. NO: Pinched index & middle fingers meeting thumb tip, ring & pinky curled
    h_no = build_hand(states=('pinched', 'pinched', 'pinched', 'curled', 'curled'), tilt_angle=15)
    templates['no'] = (h_no, None)
    
    # 10. PLEASE: Flat palm over chest (all fingers together, thumb alongside)
    h_please = build_hand(states=('across_palm', 'extended', 'extended', 'extended', 'extended'), tilt_angle=30)
    templates['please'] = (h_please, None)
    
    # 11. SORRY: Fist with thumb over fingers, tilted on chest
    h_sorry = build_hand(states=('across_palm', 'curled', 'curled', 'curled', 'curled'), tilt_angle=-25)
    templates['sorry'] = (h_sorry, None)
    
    # 12. FRIEND: 2 hands with hooked index fingers
    h1_fr = build_hand(wrist=(0.42, 0.65), states=('curled', 'hooked', 'curled', 'curled', 'curled'), tilt_angle=20)
    h2_fr = build_hand(wrist=(0.58, 0.65), states=('curled', 'hooked', 'curled', 'curled', 'curled'), tilt_angle=-20)
    templates['friend'] = (h1_fr, h2_fr)
    
    # 13. TIME: 2 hands: Hand 1 horizontal wrist, Hand 2 index finger pointing at Hand 1 wrist
    h1_time = build_hand(wrist=(0.35, 0.65), states=('curled', 'curled', 'curled', 'curled', 'curled'), tilt_angle=75)
    h2_time = build_hand(wrist=(0.60, 0.55), states=('curled', 'extended', 'curled', 'curled', 'curled'), tilt_angle=-45)
    templates['time'] = (h1_time, h2_time)
    
    # 14. STOP: 2 hands: Hand 1 horizontal palm, Hand 2 vertical blade chopping into it
    h1_stop = build_hand(wrist=(0.35, 0.70), states=('extended', 'extended', 'extended', 'extended', 'extended'), tilt_angle=85)
    h2_stop = build_hand(wrist=(0.58, 0.55), states=('extended', 'extended', 'extended', 'extended', 'extended'), tilt_angle=0)
    templates['stop'] = (h1_stop, h2_stop)
    
    # 15. LOVE: ILY sign: Thumb + Index + Pinky extended, Middle & Ring curled
    h_love = build_hand(states=('extended', 'extended', 'curled', 'curled', 'extended'), tilt_angle=0)
    templates['love'] = (h_love, None)
    
    return templates

def augment_vector(coords, num_variations=400):
    points = coords.reshape(42, 2).copy()
    augmented = [coords]
    is_two_handed = not np.allclose(points[21:], points[0], atol=1e-3)
    
    for _ in range(num_variations):
        p = points.copy()
        
        # 1. Rotation (-15 to +15 deg)
        ang = math.radians(np.random.uniform(-15.0, 15.0))
        cos_a, sin_a = math.cos(ang), math.sin(ang)
        rot_mat = np.array([[cos_a, -sin_a], [sin_a, cos_a]])
        p = p @ rot_mat.T
        
        # 2. Aspect ratio / tilt
        sx = np.random.uniform(0.92, 1.08)
        sy = np.random.uniform(0.92, 1.08)
        p[:, 0] *= sx
        p[:, 1] *= sy
        
        # 3. Two-hand offset
        if is_two_handed:
            h2_off = np.random.uniform(-0.04, 0.04, size=2)
            p[21:, 0] += h2_off[0]
            p[21:, 1] += h2_off[1]
            
        # 4. Joint jitter (finger tremor & natural hand variance)
        jitter = np.random.normal(0, 0.015, size=p.shape)
        jitter[0] = 0.0 # wrist fixed
        if not is_two_handed:
            jitter[21:] = 0.0
        p += jitter
        
        # Normalize to max absolute 1.0
        max_val = np.max(np.abs(p))
        if max_val > 0:
            p /= max_val
            
        augmented.append(p.flatten())
        
    return augmented

print("Building ISL daily words geometric templates...")
templates = generate_canonical_samples()

rows = []
for word, (h1, h2) in templates.items():
    norm_vec = normalize_points(h1, h2)
    aug_samples = augment_vector(norm_vec, num_variations=500)
    print(f"Generated {len(aug_samples)} augmented samples for word: '{word}'")
    for s in aug_samples:
        row_dict = {f"h{h}_x{i}": s[h*42 + i*2] for h in range(2) for i in range(21)}
        row_dict.update({f"h{h}_y{i}": s[h*42 + i*2 + 1] for h in range(2) for i in range(21)})
        row_dict["label"] = word
        rows.append(row_dict)

df_words = pd.DataFrame(rows)
print(f"\nTotal word samples generated: {len(df_words)}")

print("Merging with existing alphabet dataset...")
df_existing = pd.read_csv("landmarks_dataset.csv")

# Filter out any old word labels if re-running
df_alphabets = df_existing[df_existing["label"].str.len() == 1]
print(f"Alphabet samples: {len(df_alphabets)} across {len(df_alphabets['label'].unique())} letters")

# Combine
df_combined = pd.concat([df_alphabets, df_words], ignore_index=True)
print(f"Combined total samples: {len(df_combined)} across {len(df_combined['label'].unique())} classes")

# Save updated dataset
df_combined.to_csv("landmarks_dataset.csv", index=False)
print("Saved combined dataset to landmarks_dataset.csv!")

# Train unified model
print("\nTraining unified Random Forest classifier on all 41 classes (A-Z + Daily Words)...")
X = df_combined.drop("label", axis=1).values
y = df_combined["label"].values

X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.15, random_state=42, stratify=y)
clf = RandomForestClassifier(n_estimators=160, max_depth=30, random_state=42, n_jobs=-1)
clf.fit(X_train, y_train)

y_pred = clf.predict(X_test)
acc = accuracy_score(y_test, y_pred)
print(f"\n{'='*50}")
print(f"Unified Model Test Accuracy: {acc:.4f} ({acc*100:.2f}%)")
print(f"{'='*50}")

# Save model and labels
with open("landmark_model.pkl", "wb") as f:
    pickle.dump(clf, f)
print("Saved model to landmark_model.pkl")

labels = sorted(df_combined['label'].unique())
labels_map = {i: label for i, label in enumerate(labels)}
with open("landmark_labels.json", "w") as f:
    json.dump({"labels": list(labels), "mapping": labels_map}, f)
print(f"Saved {len(labels)} classes to landmark_labels.json:")
print(labels)
