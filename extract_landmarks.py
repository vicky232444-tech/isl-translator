import os
import cv2
import mediapipe as mp
import csv
import numpy as np
from concurrent.futures import ProcessPoolExecutor, as_completed

DATASET_DIR = "new_dataset_ISL/dataset - Gesture Speech"
OUTPUT_FILE = "landmarks_dataset.csv"

header = []
for h in range(2):
    for i in range(21):
        header.extend([f"h{h}_x{i}", f"h{h}_y{i}"])
header.append("label")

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

def process_folder(letter_folder):
    mp_hands = mp.solutions.hands
    hands = mp_hands.Hands(static_image_mode=True, max_num_hands=2, min_detection_confidence=0.2)
    
    folder_path = os.path.join(DATASET_DIR, letter_folder)
    if not os.path.isdir(folder_path): return []
    
    rows = []
    count = 0
    for img_file in os.listdir(folder_path):
        if count >= 200: break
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
            norm_lm.append(letter_folder)
            rows.append(norm_lm)
            count += 1
            
    hands.close()
    print(f"Processed '{letter_folder}'", flush=True)
    return rows

if __name__ == '__main__':
    print("Extracting 2-HAND landmarks for ISL using Multiprocessing...")
    
    all_data_rows = []
    folders = [f for f in sorted(os.listdir(DATASET_DIR)) if os.path.isdir(os.path.join(DATASET_DIR, f))]
    
    with ProcessPoolExecutor() as executor:
        futures = {executor.submit(process_folder, f): f for f in folders}
        for future in as_completed(futures):
            try:
                rows = future.result()
                all_data_rows.extend(rows)
            except Exception as e:
                print(f"Error: {e}")
                
    with open(OUTPUT_FILE, "w", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(header)
        writer.writerows(all_data_rows)
        
    print(f"\nSaved {len(all_data_rows)} two-hand samples to {OUTPUT_FILE}")
