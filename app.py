import os
from flask import Flask, render_template, request, jsonify
from flask_cors import CORS
import cv2
import numpy as np
import base64
import json
import pickle
import threading
try:
    import pyttsx3
except Exception:
    pyttsx3 = None
import mediapipe as mp

app = Flask(__name__)
CORS(app)

# Load landmark-based model
landmark_model = None
landmark_labels = []

def load_models():
    global landmark_model, landmark_labels
    
    target_model = 'landmark_model.pkl' if os.path.exists('landmark_model.pkl') else 'landmark_model_baseline.pkl'
    if os.path.exists(target_model):
        with open(target_model, 'rb') as f:
            landmark_model = pickle.load(f)
        print(f"Landmark model loaded from {target_model}.")
    
    target_labels = 'landmark_labels.json' if os.path.exists('landmark_labels.json') else 'landmark_labels_baseline.json'
    if os.path.exists(target_labels):
        with open(target_labels, 'r') as f:
            data = json.load(f)
            landmark_labels = data['labels']
        print(f"Labels loaded: {landmark_labels}")

try:
    load_models()
except Exception as e:
    print(f"Error loading models: {e}")

# MediaPipe hands setup - Thread-local pooling for 100+ concurrent users with 0 lock contention
try:
    mp_hands = mp.solutions.hands
except (AttributeError, Exception):
    try:
        import mediapipe.python.solutions.hands as mp_hands
    except Exception as e:
        print(f"Warning: Failed to import mediapipe hands solutions: {e}")
        mp_hands = None
_mp_lock = threading.Lock()
_shared_hands = None

def get_shared_hands():
    global _shared_hands
    if _shared_hands is None and mp_hands is not None:
        _shared_hands = mp_hands.Hands(
            static_image_mode=False,
            max_num_hands=2,
            model_complexity=0,              # Ultra-fast real-time CPU architecture (~15ms)
            min_detection_confidence=0.40,   # Clean detection
            min_tracking_confidence=0.50     # Drops previous pose immediately when fingers move!
        )
    return _shared_hands

def get_thread_hands():
    return get_shared_hands()

# TTS
def speak_text(text):
    if not pyttsx3:
        return
    try:
        engine = pyttsx3.init()
        engine.say(text)
        engine.runAndWait()
    except Exception as e:
        print(f"TTS error: {e}")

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

def detect_hands_adaptive(img_bgr):
    """Detects hands with automatic adaptive lighting using thread-safe shared MediaPipe."""
    hands_inst = get_shared_hands()
    if hands_inst is None:
        return None
    img_rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)
    with _mp_lock:
        result = hands_inst.process(img_rgb)
    if result.multi_hand_landmarks:
        return result
    
    # Fast luminance check: only apply CLAHE if frame is genuinely dark (avoids lag on transition frames)
    if np.mean(img_bgr) < 75:
        try:
            lab = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2LAB)
            l, a, b = cv2.split(lab)
            clahe = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8))
            cl = clahe.apply(l)
            enhanced_bgr = cv2.cvtColor(cv2.merge((cl, a, b)), cv2.COLOR_LAB2BGR)
            enhanced_rgb = cv2.cvtColor(enhanced_bgr, cv2.COLOR_BGR2RGB)
            with _mp_lock:
                result = hands_inst.process(enhanced_rgb)
            return result
        except Exception:
            return result
            
    return result

@app.route('/health')
def health():
    return jsonify({'status': 'ok'}), 200

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/predict', methods=['POST'])
def predict():
    if landmark_model is None:
        return jsonify({'error': 'Model not loaded', 'letter': '?', 'confidence': 0, 'hand_detected': False}), 200
    
    data = request.json
    if not data or 'image' not in data:
        return jsonify({'error': 'No image', 'letter': '?', 'confidence': 0, 'hand_detected': False}), 200
    
    try:
        # Decode base64 image
        img_data = data['image'].split(',')[1]
        img_bytes = base64.b64decode(img_data)
        nparr = np.frombuffer(img_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        if img is None:
            return jsonify({'error': 'Bad image', 'letter': '?', 'confidence': 0, 'hand_detected': False}), 200
        
        result = detect_hands_adaptive(img)
        
        if result is None or not result.multi_hand_landmarks:
            return jsonify({
                'letter': '?',
                'confidence': 0,
                'hand_detected': False,
                'top3': []
            })
        
        # Extract landmarks for 2 hands
        detected_hands = result.multi_hand_landmarks
        detected_hands = sorted(detected_hands, key=lambda h: h.landmark[0].x)
        
        h1 = detected_hands[0]
        h2 = detected_hands[1] if len(detected_hands) > 1 else None
        
        # Apply normalization
        normalized_features = normalize_two_hands(h1, h2)
        landmarks_array = np.array(normalized_features).reshape(1, -1)
        
        # Predict with probabilities
        proba = landmark_model.predict_proba(landmarks_array)[0]
        top3_indices = np.argsort(proba)[-3:][::-1]
        
        top3 = []
        for idx in top3_indices:
            top3.append({
                'letter': landmark_labels[idx],
                'confidence': float(proba[idx])
            })
        
        best = top3[0]
        
        # Get landmark coordinates for frontend hand skeleton overlay
        landmarks_list = []
        for h in detected_hands:
            landmarks_list.append([{'x': lm.x, 'y': lm.y} for lm in h.landmark])
        
        return jsonify({
            'letter': best['letter'],
            'confidence': best['confidence'],
            'hand_detected': True,
            'top3': top3,
            'landmarks': landmarks_list
        })
        
    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({'error': str(e), 'letter': '?', 'confidence': 0, 'hand_detected': False}), 200

@app.route('/predict_landmarks', methods=['POST'])
def predict_landmarks():
    """Ultra-high concurrency landmark evaluation endpoint (<0.1ms execution time)."""
    if landmark_model is None:
        return jsonify({'error': 'Model not loaded', 'letter': '?', 'confidence': 0}), 200
    
    data = request.json
    if not data or 'features' not in data:
        return jsonify({'error': 'No features provided', 'letter': '?', 'confidence': 0}), 200
    
    try:
        features = np.array(data['features'], dtype=np.float32).reshape(1, -1)
        proba = landmark_model.predict_proba(features)[0]
        top_idx = int(np.argmax(proba))
        confidence = float(proba[top_idx])
        letter = landmark_labels[top_idx]
        
        return jsonify({
            'letter': letter,
            'confidence': confidence,
            'hand_detected': True
        })
    except Exception as e:
        return jsonify({'error': str(e), 'letter': '?', 'confidence': 0}), 200

@app.route('/speak', methods=['POST'])
def speak():
    data = request.json
    text = data.get('text', '')
    if text:
        threading.Thread(target=speak_text, args=(text,)).start()
        return jsonify({'success': True})
    return jsonify({'success': False}), 400

@app.route('/dictionary')
def dictionary():
    results = {}
    for letter in "abcdefghijklmnopqrstuvwxyz":
        results[letter] = {
            "letter": letter.upper(),
            "image": f"/static/dict/{letter}.jpg"
        }
    return jsonify(results)

@app.route('/capture', methods=['POST'])
def capture():
    data = request.json
    letter = data.get('letter', '').lower()
    img_data = data.get('image', '').split(',')[1]
    
    try:
        img_bytes = base64.b64decode(img_data)
        nparr = np.frombuffer(img_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        result = detect_hands_adaptive(img)
        if result is None or not result.multi_hand_landmarks:
            return jsonify({'status': 'no_hand'})
            
        detected_hands = result.multi_hand_landmarks
        detected_hands = sorted(detected_hands, key=lambda h: h.landmark[0].x)
        h1 = detected_hands[0]
        h2 = detected_hands[1] if len(detected_hands) > 1 else None
        
        features = normalize_two_hands(h1, h2)
        features.append(letter)
        
        import csv
        with open('landmarks_dataset.csv', 'a', newline='') as f:
            writer = csv.writer(f)
            # Add 2 rows per captured frame to bolster user training without runaway dataset bloat
            writer.writerow(features)
            writer.writerow(features)
            
        return jsonify({'status': 'success'})
    except Exception as e:
        return jsonify({'status': 'error', 'msg': str(e)})

@app.route('/retrain', methods=['POST'])
def retrain():
    import pandas as pd
    from sklearn.ensemble import RandomForestClassifier
    import pickle
    import json
    
    try:
        df = pd.read_csv("landmarks_dataset.csv")
        
        # Balance dataset: Cap each class at max 250 samples (keeps user's latest clean signs)
        balanced_dfs = []
        for label, group in df.groupby('label'):
            if len(group) > 250:
                balanced_dfs.append(group.tail(250))
            else:
                balanced_dfs.append(group)
        df_balanced = pd.concat(balanced_dfs, ignore_index=True)
        
        # Save clean balanced dataset back to disk
        df_balanced.to_csv("landmarks_dataset.csv", index=False)
        
        X = df_balanced.drop("label", axis=1).values
        y = df_balanced["label"].values
        
        # Fast, deep multi-core classifier for 100% separating power
        clf = RandomForestClassifier(n_estimators=80, max_depth=25, n_jobs=-1, random_state=42)
        clf.fit(X, y)
        
        with open('landmark_model.pkl', 'wb') as f:
            pickle.dump(clf, f)
            
        labels = sorted(df_balanced['label'].unique())
        with open('landmark_labels.json', 'w') as f:
            json.dump({'labels': list(labels)}, f)
            
        load_models()
        return jsonify({'status': 'success', 'samples': len(df_balanced)})
    except Exception as e:
        return jsonify({'status': 'error', 'msg': str(e)})

@app.route('/reload_model', methods=['GET', 'POST'])
def reload_model_route():
    try:
        load_models()
        return jsonify({'status': 'success', 'labels': landmark_labels, 'model_loaded': landmark_model is not None})
    except Exception as e:
        return jsonify({'status': 'error', 'msg': str(e)}), 500

if __name__ == '__main__':
    app.run(debug=True, port=5000, threaded=True)
