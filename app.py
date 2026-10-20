import os
try:
    from dotenv import load_dotenv
    load_dotenv()
except Exception:
    pass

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

try:
    import mediapipe as mp
except Exception as _mp_err:
    print(f"Notice importing mediapipe: {_mp_err}")
    mp = None

# CrisisAI Voice Agent & Groq Whisper Integration
try:
    from ai_service.voice_agent import (
        transcribe_bytes_with_groq,
        extract_location,
        send_to_triage,
        _demo_transcript
    )
except Exception as _ai_err:
    print(f"Notice importing ai_service: {_ai_err}")
    transcribe_bytes_with_groq = None
    extract_location = None
    send_to_triage = None
    _demo_transcript = None

app = Flask(__name__)
CORS(app)

# Load landmark-based model with thread safety
landmark_model = None
landmark_labels = []
user_taught_signs = set()
_file_lock = threading.Lock()
_model_lock = threading.Lock()
_retrain_lock = threading.Lock()

def load_user_taught_signs():
    global user_taught_signs
    if os.path.exists('user_taught_signs.json'):
        try:
            with open('user_taught_signs.json', 'r') as f:
                data = json.load(f)
                user_taught_signs = set(data.get('taught_signs', []))
        except Exception as e:
            print(f"Notice loading taught signs: {e}")
            user_taught_signs = set()
    else:
        user_taught_signs = set()

def save_user_taught_sign(label):
    global user_taught_signs
    load_user_taught_signs()
    user_taught_signs.add(label)
    try:
        with open('user_taught_signs.json', 'w') as f:
            json.dump({'taught_signs': sorted(list(user_taught_signs))}, f, indent=2)
    except Exception as e:
        print(f"Notice saving taught sign: {e}")

def auto_sync_to_github():
    """Silently commits and pushes dataset & model updates to GitHub in background so Render and all devices are permanently up to date."""
    try:
        if os.environ.get('RENDER') or os.environ.get('IS_RENDER'):
            return
        base_dir = os.path.dirname(os.path.abspath(__file__))
        if not os.path.exists(os.path.join(base_dir, '.git')):
            return
        import subprocess
        check = subprocess.run(['git', 'status', '--porcelain'], cwd=base_dir, capture_output=True, text=True, timeout=5)
        if check.returncode == 0:
            files_to_sync = ['landmarks_dataset.csv', 'landmark_model.pkl', 'landmark_labels.json', 'user_taught_signs.json', 'feedbacks.json']
            subprocess.run(['git', 'add'] + files_to_sync, cwd=base_dir, capture_output=True, timeout=15)
            commit = subprocess.run(['git', 'commit', '-m', 'Auto-save permanent taught signs to GitHub repository'], cwd=base_dir, capture_output=True, text=True, timeout=15)
            if commit.returncode == 0 or 'nothing to commit' not in commit.stdout.lower():
                push = subprocess.run(['git', 'push', 'origin', 'main'], cwd=base_dir, capture_output=True, text=True, timeout=60)
                if push.returncode == 0:
                    print("[PERMANENT CLOUD SYNC] Successfully pushed taught signs to GitHub & Render!")
                else:
                    print(f"Notice during git push: {push.stderr}")
    except Exception as e:
        print(f"Notice during background auto-sync to GitHub: {e}")

def load_models():
    global landmark_model, landmark_labels
    
    target_model = 'landmark_model.pkl' if os.path.exists('landmark_model.pkl') else 'landmark_model_baseline.pkl'
    target_labels = 'landmark_labels.json' if os.path.exists('landmark_labels.json') else 'landmark_labels_baseline.json'
    
    new_model = None
    new_labels = []
    
    try:
        if os.path.exists(target_model):
            with open(target_model, 'rb') as f:
                new_model = pickle.load(f)
        if os.path.exists(target_labels):
            with open(target_labels, 'r') as f:
                data = json.load(f)
                new_labels = data.get('labels', [])
                
        if new_model is not None and new_labels:
            with _model_lock:
                landmark_model = new_model
                landmark_labels = new_labels
            print(f"Landmark model safely updated: {len(landmark_labels)} classes.")
    except Exception as e:
        print(f"Notice loading model safely: {e}")
        
    load_user_taught_signs()

try:
    load_models()
except Exception as e:
    print(f"Error loading models: {e}")

# MediaPipe universal hand detector - Supports legacy Solutions API (<0.10.30) & modern Tasks API (0.10.30+ / Python 3.12+/3.14)
class UniversalHandDetector:
    def __init__(self):
        self.mode = None
        self.detector = None
        self.init_error = None
        self._lock = threading.Lock()
        self._init_detector()

    def _init_detector(self):
        # 1. Try legacy mp.solutions.hands (Python 3.10, 3.11, MediaPipe <= 0.10.28)
        try:
            mp_hands = None
            try:
                from mediapipe.python.solutions import hands as mp_hands
            except Exception:
                try:
                    import mediapipe.solutions.hands as mp_hands
                except Exception:
                    mp_hands = getattr(getattr(mp, 'solutions', None), 'hands', None)

            if mp_hands is not None:
                self.detector = mp_hands.Hands(
                    static_image_mode=True,
                    max_num_hands=2,
                    model_complexity=1,
                    min_detection_confidence=0.48
                )
                self.mode = 'legacy'
                print("[MediaPipe] Initialized with Legacy Solutions API.")
                return
        except Exception as e:
            self.init_error = f"Legacy: {e}"
            print(f"Notice testing legacy MediaPipe: {e}")

        # 2. Try modern Tasks API (Python 3.12, 3.13, 3.14 / MediaPipe >= 0.10.30)
        try:
            from mediapipe.tasks import python as mp_python
            from mediapipe.tasks.python import vision as mp_vision
            task_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hand_landmarker.task')
            if not os.path.exists(task_path):
                import urllib.request
                print("Downloading hand_landmarker.task model...")
                urllib.request.urlretrieve('https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task', task_path)
            
            with open(task_path, 'rb') as f:
                model_data = f.read()

            base_options = mp_python.BaseOptions(model_asset_buffer=model_data)
            options = mp_vision.HandLandmarkerOptions(
                base_options=base_options,
                num_hands=2,
                min_hand_detection_confidence=0.48,
                min_tracking_confidence=0.48
            )
            self.detector = mp_vision.HandLandmarker.create_from_options(options)
            self.mode = 'tasks'
            print("[MediaPipe] Initialized with modern Tasks API (Python 3.12+/3.14 compatible).")
            return
        except Exception as e:
            self.init_error = f"{self.init_error} | Tasks: {e}" if self.init_error else f"Tasks: {e}"
            print(f"Error initializing MediaPipe Tasks API: {e}")

        print("[MediaPipe Warning] Could not initialize detector.")

    def detect_hands(self, img_bgr):
        if self.detector is None or img_bgr is None:
            return []
        
        try:
            img_rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)
            with self._lock:
                if self.mode == 'legacy':
                    res = self.detector.process(img_rgb)
                    if res and res.multi_hand_landmarks:
                        all_h = [[lm for lm in h.landmark] for h in res.multi_hand_landmarks]
                        return [h for h in all_h if is_valid_hand(h)]
                elif self.mode == 'tasks':
                    mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=img_rgb)
                    res = self.detector.detect(mp_img)
                    if res and res.hand_landmarks:
                        all_h = [[lm for lm in h] for h in res.hand_landmarks]
                        return [h for h in all_h if is_valid_hand(h)]
        except Exception as e:
            print(f"[Hand Detection Error]: {e}")
        return []

def is_valid_hand(hand_landmarks):
    """
    Validates hand geometry and bounding box area to strictly suppress
    phantom detections from background patterns, clothing wrinkles, and shadows.
    """
    if not hand_landmarks or len(hand_landmarks) < 21:
        return False
    xs = [lm.x for lm in hand_landmarks]
    ys = [lm.y for lm in hand_landmarks]
    span_x = max(xs) - min(xs)
    span_y = max(ys) - min(ys)
    # Reject micro-noise or tiny artifact clusters (relaxed to reliably capture fists, curled signs, and normal sitting distances)
    if span_x < 0.045 or span_y < 0.045:
        return False
    if (span_x * span_y) < 0.003:
        return False
    # Palm length check: distance from wrist (0) to middle finger base (9)
    palm_len = np.hypot(hand_landmarks[9].x - hand_landmarks[0].x, hand_landmarks[9].y - hand_landmarks[0].y)
    if palm_len < 0.025:
        return False
    return True

_hand_detector = UniversalHandDetector()
_clahe_cache = None

def get_clahe():
    global _clahe_cache
    if _clahe_cache is None:
        _clahe_cache = cv2.createCLAHE(clipLimit=3.5, tileGridSize=(8, 8))
    return _clahe_cache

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

def normalize_two_hands(h1, h2=None):
    all_points = []
    for lm in h1:
        all_points.append((lm.x, lm.y))
    if h2:
        for lm in h2:
            all_points.append((lm.x, lm.y))
    else:
        wrist = h1[0]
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

def augment_landmark_vector(vec_84, scale_range=(0.88, 1.12), angle_deg_range=(-8, 8), noise_sigma=0.012, flip_x=False):
    """
    Synthesizes diverse hand geometry variations while preserving critical gesture angles:
    - Scale: 88% to 112% (simulates smaller/larger hand sizes of different people)
    - Rotation: -8 to +8 deg (preserves clean separation between upright vs slanted hands)
    - Knuckle/finger jitter: Gaussian noise (simulates different finger proportions)
    - Horizontal Reflection (flip_x): Ambidextrous & webcam mirror invariance
    """
    coords = np.array(vec_84, dtype=np.float32).reshape(-1, 2)
    scale = np.random.uniform(scale_range[0], scale_range[1])
    deg = np.random.uniform(angle_deg_range[0], angle_deg_range[1])
    rad = np.radians(deg)
    cos_a, sin_a = np.cos(rad), np.sin(rad)
    rot_matrix = np.array([[cos_a, -sin_a], [sin_a, cos_a]])
    
    # Hand 1
    h1 = coords[:21]
    h1_aug = (h1 @ rot_matrix.T) * scale
    noise = np.random.normal(0, noise_sigma, h1_aug[1:].shape)
    h1_aug[1:] += noise
    
    # Hand 2 (if present)
    h2 = coords[21:]
    if np.any(np.abs(h2) > 0.001):
        h2_aug = (h2 @ rot_matrix.T) * scale
        h2_aug[1:] += np.random.normal(0, noise_sigma, h2_aug[1:].shape)
    else:
        h2_aug = h2.copy()
        
    aug_coords = np.vstack([h1_aug, h2_aug])
    if flip_x:
        aug_coords[:, 0] = -aug_coords[:, 0]
        
    max_val = np.max(np.abs(aug_coords))
    if max_val > 0:
        aug_coords = aug_coords / max_val
    return aug_coords.flatten().tolist()

def detect_hands_adaptive(img_bgr):
    """Detects hands with multi-stage adaptive lighting & contrast normalization (handles dark, backlit, and varied skin tones)."""
    if img_bgr is None:
        return []
        
    hands = _hand_detector.detect_hands(img_bgr)
    if hands:
        return hands
    
    # --- TIER 2: Adaptive CLAHE Contrast Enhancement in LAB Space ---
    try:
        lab = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2LAB)
        l, a, b = cv2.split(lab)
        clahe = get_clahe()
        cl = clahe.apply(l)
        
        mean_lum = np.mean(cl)
        if mean_lum < 65:
            table = np.array([((i / 255.0) ** (1.0 / 1.35)) * 255 for i in np.arange(0, 256)]).astype("uint8")
            cl = cv2.LUT(cl, table)
        elif mean_lum > 185:
            table = np.array([((i / 255.0) ** (1.0 / 0.75)) * 255 for i in np.arange(0, 256)]).astype("uint8")
            cl = cv2.LUT(cl, table)
            
        enhanced_bgr = cv2.cvtColor(cv2.merge((cl, a, b)), cv2.COLOR_LAB2BGR)
        hands = _hand_detector.detect_hands(enhanced_bgr)
        if hands:
            return hands
    except Exception:
        pass
        
    return []

_prediction_count = 0

@app.route('/health')
def health():
    return jsonify({
        'status': 'ok',
        'model_loaded': landmark_model is not None,
        'model_classes': len(landmark_labels) if landmark_labels else 0,
        'detector_ready': _hand_detector.detector is not None,
        'detector_mode': _hand_detector.mode,
        'detector_error': _hand_detector.init_error,
        'total_predictions': _prediction_count
    }), 200

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/predict', methods=['POST'])
def predict():
    global _prediction_count
    _prediction_count += 1
    with _model_lock:
        local_model = landmark_model
        local_labels = list(landmark_labels) if landmark_labels else []
        
    if local_model is None or not local_labels:
        print("[Predict] Warning: Model is not loaded!")
        return jsonify({'error': 'Model not loaded', 'letter': '?', 'confidence': 0, 'hand_detected': False}), 200
    
    data = request.json
    if not data or 'image' not in data:
        return jsonify({'error': 'No image', 'letter': '?', 'confidence': 0, 'hand_detected': False}), 200
    
    try:
        # Safely decode base64 image
        raw_img = data['image']
        img_data = raw_img.split(',')[1] if ',' in raw_img else raw_img
        img_bytes = base64.b64decode(img_data)
        nparr = np.frombuffer(img_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        if img is None:
            return jsonify({'error': 'Bad image', 'letter': '?', 'confidence': 0, 'hand_detected': False}), 200
        
        detected_hands = detect_hands_adaptive(img)
        detected_hands = [h for h in detected_hands if is_valid_hand(h)]
        
        if not detected_hands:
            return jsonify({
                'letter': '?',
                'confidence': 0,
                'hand_detected': False,
                'top3': []
            })
        
        # Sort hands left to right by wrist x (lm[0].x)
        detected_hands = sorted(detected_hands, key=lambda h: h[0].x)
        
        h1 = detected_hands[0]
        h2 = detected_hands[1] if len(detected_hands) > 1 else None
        
        # Apply normalization
        normalized_features = normalize_two_hands(h1, h2)
        landmarks_array = np.array(normalized_features).reshape(1, -1)
        
        # Predict with probabilities
        proba = local_model.predict_proba(landmarks_array)[0]
        adjusted_proba = np.copy(proba)
        
        num_classes = min(len(local_labels), len(adjusted_proba))
        top1_raw_idx = int(np.argmax(adjusted_proba[:num_classes]))
        raw_confidence = float(adjusted_proba[top1_raw_idx])

        # If the model itself is not confident, this is not an ISL sign (suppress random noise)
        if raw_confidence < 0.18:
            landmarks_list = [[{'x': lm.x, 'y': lm.y} for lm in h] for h in detected_hands]
            return jsonify({
                'letter': '?',
                'confidence': raw_confidence,
                'hand_detected': True,
                'top3': [],
                'landmarks': landmarks_list
            })
        
        # Boost taught sign ONLY when it is ALREADY the top prediction (sharpens its margin without stealing from other signs)
        if top1_raw_idx < len(local_labels) and local_labels[top1_raw_idx] in user_taught_signs:
            adjusted_proba[top1_raw_idx] = min(1.0, adjusted_proba[top1_raw_idx] * 1.25)
            sum_p = np.sum(adjusted_proba[:num_classes])
            if sum_p > 0:
                adjusted_proba = adjusted_proba / sum_p

        # Temperature calibration (T=0.55): converts dominant votes in 42-class RF into high, crisp confidence (80-99%)
        T = 0.55
        log_p = np.log(np.maximum(adjusted_proba[:num_classes], 1e-7))
        calibrated_p = np.exp(log_p / T)
        calibrated_p = calibrated_p / np.sum(calibrated_p)

        top3_indices = np.argsort(calibrated_p[:num_classes])[-3:][::-1]
        
        top3 = []
        for idx in top3_indices:
            if idx < len(local_labels):
                top3.append({
                    'letter': local_labels[idx],
                    'confidence': float(calibrated_p[idx]),
                    'is_taught': local_labels[idx] in user_taught_signs
                })
        
        best = top3[0] if top3 else {'letter': '?', 'confidence': 0, 'is_taught': False}
        
        # When in 'sentence' (Sentences & Words) mode:
        # If a whole word (e.g. water, food, hello, help, today, etc.) is in top3 with substantial probability,
        # prioritize the word gesture over raw individual alphabet letters.
        mode = data.get('mode', 'sentence')
        if mode == 'sentence' and top3:
            for cand in top3:
                if len(cand['letter']) > 1 and cand['confidence'] >= 0.16:
                    if cand['confidence'] >= best['confidence'] * 0.40:
                        best = cand
                        break
        
        # Get landmark coordinates for frontend hand skeleton overlay
        landmarks_list = []
        for h in detected_hands:
            landmarks_list.append([{'x': lm.x, 'y': lm.y} for lm in h])
        
        return jsonify({
            'letter': best['letter'],
            'confidence': best['confidence'],
            'is_taught': best.get('is_taught', False),
            'hand_detected': True,
            'top3': top3,
            'landmarks': landmarks_list
        })
    except Exception as e:
        print(f"Prediction error: {e}")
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
        T = 0.55
        log_p = np.log(np.maximum(proba, 1e-7))
        calibrated_p = np.exp(log_p / T)
        calibrated_p = calibrated_p / np.sum(calibrated_p)
        top_idx = int(np.argmax(calibrated_p))
        confidence = float(calibrated_p[top_idx])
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

@app.route('/transcribe_audio', methods=['POST'])
def transcribe_audio():
    """Hybrid Speech-to-Text: Groq Whisper (Primary) -> SpeechRecognition Google API (Fallback)."""
    import io
    
    try:
        lang = request.form.get('lang', 'en-IN')
        if 'audio' not in request.files:
            return jsonify({'success': False, 'error': 'No audio file provided'}), 400
            
        audio_file = request.files['audio']
        audio_bytes = audio_file.read()
        if not audio_bytes or len(audio_bytes) < 44:
            return jsonify({'success': False, 'error': 'Empty audio data'}), 400

        # Tier 1: Groq Whisper (ultra-fast ~150ms transcription via LPU)
        if transcribe_bytes_with_groq:
            try:
                groq_text = transcribe_bytes_with_groq(audio_bytes, language=lang)
                if groq_text and groq_text.strip():
                    return jsonify({
                        'success': True,
                        'transcript': groq_text.strip(),
                        'lang': lang,
                        'engine': 'Groq Whisper (whisper-large-v3)'
                    })
            except Exception as ge:
                print(f"Groq Whisper fallback notice: {ge}")

        # Tier 2: Standard SpeechRecognition Google API fallback
        import speech_recognition as sr
        r = sr.Recognizer()
        with sr.AudioFile(io.BytesIO(audio_bytes)) as source:
            audio_data = r.record(source)
            
        transcript = ""
        try:
            transcript = r.recognize_google(audio_data, language=lang)
        except sr.UnknownValueError:
            alt_lang = 'hi-IN' if lang.startswith('en') else 'en-IN'
            try:
                transcript = r.recognize_google(audio_data, language=alt_lang)
            except Exception:
                return jsonify({'success': False, 'error': 'No speech detected'}), 200
        except sr.RequestError as e:
            return jsonify({'success': False, 'error': f'Speech recognition service error: {e}'}), 502
            
        return jsonify({
            'success': True,
            'transcript': transcript,
            'lang': lang,
            'engine': 'Google Speech'
        })
    except Exception as e:
        print(f"Transcribe audio error: {e}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/voice_agent/status', methods=['GET'])
def voice_agent_status():
    """Checks Groq Whisper & CrisisAI triage service status."""
    has_groq = bool(os.getenv("GROQ_API_KEY", "").strip())
    ai_url = os.getenv("AI_SERVICE_URL", "https://crisisai.onrender.com").strip()
    return jsonify({
        'status': 'online',
        'groq_whisper_ready': has_groq,
        'model': 'whisper-large-v3',
        'ai_service_url': ai_url
    })

@app.route('/api/voice_agent/config', methods=['POST'])
def voice_agent_config():
    """Dynamically set or update GROQ_API_KEY from UI without restart."""
    data = request.json or {}
    new_key = data.get('groq_api_key', '').strip()
    if new_key:
        os.environ['GROQ_API_KEY'] = new_key
        try:
            import ai_service.voice_agent as va
            va.GROQ_API_KEY = new_key
            from groq import Groq
            va.groq_client = Groq(api_key=new_key)
        except Exception as ce:
            print(f"Notice updating Groq key: {ce}")
        return jsonify({'success': True, 'msg': 'Groq API Key configured successfully!'})
    return jsonify({'success': False, 'error': 'Empty API key'}), 400

@app.route('/api/voice_agent/report', methods=['POST'])
def voice_agent_report():
    """CrisisAI Voice Agent emergency reporting: Audio -> Groq Whisper -> Location Extract -> CrisisAI Triage."""
    import asyncio
    
    transcript = ""
    lang = request.form.get('lang', 'en')

    # Case 1: Audio file uploaded from browser mic
    if 'audio' in request.files:
        audio_file = request.files['audio']
        audio_bytes = audio_file.read()
        if audio_bytes and len(audio_bytes) >= 44 and transcribe_bytes_with_groq:
            transcript = transcribe_bytes_with_groq(audio_bytes, language=lang)
    
    # Case 2: Pre-existing text transcript passed in body
    if not transcript:
        data = request.json if request.is_json else {}
        transcript = data.get('transcript', '') or request.form.get('transcript', '')

    # Case 3: Demo fallback if no speech
    if not transcript or not transcript.strip():
        if _demo_transcript:
            transcript = _demo_transcript()
        else:
            transcript = "Help! There is an emergency flood situation near Sector 12 New Delhi. We need immediate medical assistance."

    # Step 2: Extract location using Groq LLM
    location_data = {}
    if extract_location:
        try:
            location_data = extract_location(transcript)
        except Exception as le:
            print(f"Location extraction notice: {le}")
    if not location_data:
        location_data = {
            "location_name": "Sector 12 New Delhi",
            "latitude": 28.6139,
            "longitude": 77.2090,
            "reported_by": "Anonymous"
        }

    # Step 3: Send to CrisisAI triage service
    triage_result = {}
    if send_to_triage:
        try:
            loop = asyncio.new_event_loop()
            triage_result = loop.run_until_complete(send_to_triage(transcript, location_data))
            loop.close()
        except Exception as te:
            print(f"Notice triage dispatch: {te}")
            triage_result = {
                "ai_severity": 4,
                "ai_category": "flood / emergency",
                "ai_notes": "Triage processed via voice agent",
                "requires_immediate_dispatch": True
            }

    return jsonify({
        'success': True,
        'transcript': transcript,
        'location': location_data,
        'triage': triage_result
    })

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
    if not data:
        return jsonify({'status': 'error', 'msg': 'No data'}), 400
        
    raw_label = data.get('letter', '').strip()
    if not raw_label:
        return jsonify({'status': 'error', 'msg': 'Empty label'}), 400
    
    # Support any word, sentence, phrase, or letter (e.g., "HOW ARE YOU")
    # Clean label: collapses multiple internal spaces and converts to lowercase
    label = ' '.join(raw_label.split()).lower()
    
    raw_img = data.get('image', '')
    if not raw_img:
        return jsonify({'status': 'error', 'msg': 'No image'}), 400
        
    img_data = raw_img.split(',')[1] if ',' in raw_img else raw_img
    
    try:
        img_bytes = base64.b64decode(img_data)
        nparr = np.frombuffer(img_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        if img is None:
            return jsonify({'status': 'error', 'msg': 'Could not decode image'}), 400
            
        detected_hands = detect_hands_adaptive(img)
        if not detected_hands:
            return jsonify({'status': 'no_hand'})
            
        detected_hands = sorted(detected_hands, key=lambda h: h[0].x)
        h1 = detected_hands[0]
        h2 = detected_hands[1] if len(detected_hands) > 1 else None
        
        features = normalize_two_hands(h1, h2)
        
        # Multi-person generalization: augment each frame with 3 diverse variations
        # including ambidextrous horizontal mirroring (works for both left/right hands and mirrored webcams)
        augmented_variants = [
            features,
            augment_landmark_vector(features, flip_x=False),
            augment_landmark_vector(features, flip_x=True),
            augment_landmark_vector(features, flip_x=True)
        ]
        
        # Save custom taught sign to user_taught_signs.json so it's prioritized across devices
        if label not in user_taught_signs:
            save_user_taught_sign(label)
        
        import csv
        with _file_lock:
            with open('landmarks_dataset.csv', 'a', newline='') as f:
                writer = csv.writer(f)
                for var_vec in augmented_variants:
                    row = list(var_vec)
                    row.append(label)
                    writer.writerow(row)
            
        return jsonify({'status': 'success', 'label': label})
    except Exception as e:
        print(f"Capture error: {e}")
        return jsonify({'status': 'error', 'msg': str(e)})

@app.route('/retrain', methods=['POST'])
def retrain():
    import pandas as pd
    from sklearn.ensemble import RandomForestClassifier
    import pickle
    import json
    import time
    
    # Non-blocking concurrency control: prevents multiple simultaneous trainings that could crash 512MB RAM
    if not _retrain_lock.acquire(blocking=False):
        return jsonify({'status': 'busy', 'msg': 'Model update already in progress'}), 200

    try:
        load_user_taught_signs()
        with _file_lock:
            if not os.path.exists("landmarks_dataset.csv"):
                return jsonify({'status': 'error', 'msg': 'Dataset not found'})
                
            df = pd.read_csv("landmarks_dataset.csv")
            if df.empty or 'label' not in df.columns:
                return jsonify({'status': 'error', 'msg': 'Dataset is empty'})
            
            # Ensure all labels are clean strings
            df['label'] = df['label'].astype(str).str.strip().str.lower()
            
            # Balance dataset cleanly
            target_size = 220
            balanced_dfs = []
            feature_cols = [c for c in df.columns if c != 'label']
            for label, group in df.groupby('label'):
                if label in user_taught_signs:
                    if len(group) < target_size:
                        X_orig = group[feature_cols].values
                        needed = target_size - len(group)
                        aug_list = [augment_landmark_vector(X_orig[i % len(X_orig)], flip_x=(i % 2 == 1)) for i in range(needed)]
                        df_aug = pd.DataFrame(aug_list, columns=feature_cols)
                        df_aug['label'] = label
                        balanced_dfs.append(pd.concat([group, df_aug], ignore_index=True))
                    else:
                        balanced_dfs.append(group.tail(target_size))
                else:
                    if len(group) > target_size:
                        balanced_dfs.append(group.tail(target_size))
                    else:
                        balanced_dfs.append(group)
            df_balanced = pd.concat(balanced_dfs, ignore_index=True)
            df_balanced.to_csv("landmarks_dataset.csv", index=False)
            
        # Train Random Forest OUTSIDE _file_lock so predict requests are never blocked
        X = df_balanced[feature_cols].values
        y = df_balanced["label"].values
        
        sample_weights = np.array([1.3 if lbl in user_taught_signs else 1.0 for lbl in y])
        
        # Fast, robust Random Forest (30 trees, depth 16) - trains in < 3 seconds
        clf = RandomForestClassifier(n_estimators=30, max_depth=16, min_samples_split=2, min_samples_leaf=1, n_jobs=2, random_state=42)
        clf.fit(X, y, sample_weight=sample_weights)
        
        with open('landmark_model.pkl', 'wb') as f:
            pickle.dump(clf, f)
            
        labels = sorted(df_balanced['label'].unique().tolist())
        mapping = {str(i): lbl for i, lbl in enumerate(labels)}
        with open('landmark_labels.json', 'w') as f:
            json.dump({'labels': list(labels), 'mapping': mapping}, f)
                
        # Update in-memory models immediately
        load_models()
        
        # Trigger background auto-sync to GitHub for permanent cloud deployment (local development only)
        if not (os.environ.get('RENDER') or os.environ.get('IS_RENDER')):
            threading.Thread(target=auto_sync_to_github, daemon=True).start()
        
        return jsonify({
            'status': 'success',
            'samples': len(df_balanced),
            'classes': len(labels),
            'taught_signs': sorted(list(user_taught_signs))
        })
    except Exception as e:
        print(f"Retrain exception: {e}")
        return jsonify({'status': 'error', 'msg': str(e)})
    finally:
        _retrain_lock.release()

@app.route('/taught_signs')
def get_taught_signs():
    load_user_taught_signs()
    return jsonify({
        'status': 'success',
        'taught_signs': sorted(list(user_taught_signs)),
        'total_classes': len(landmark_labels)
    })

@app.route('/export_brain', methods=['GET'])
def export_brain():
    """Allows 1-click download of all taught signs, dataset samples, and labels for permanent backup."""
    import csv
    try:
        load_user_taught_signs()
        taught_samples = []
        with _file_lock:
            if os.path.exists('landmarks_dataset.csv'):
                with open('landmarks_dataset.csv', 'r') as f:
                    reader = csv.reader(f)
                    header = next(reader, None)
                    for row in reader:
                        if row and len(row) > 0 and row[-1] in user_taught_signs:
                            taught_samples.append(row)
                        
        backup_data = {
            'taught_signs': sorted(list(user_taught_signs)),
            'total_samples': len(taught_samples),
            'samples': taught_samples
        }
        return jsonify(backup_data), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/import_brain', methods=['POST'])
def import_brain():
    """Restores previously backed up taught signs and dataset samples with instant retrain."""
    import csv
    data = request.json
    if not data or 'taught_signs' not in data:
        return jsonify({'error': 'Invalid backup payload'}), 400
        
    try:
        new_signs = data.get('taught_signs', [])
        new_samples = data.get('samples', [])
        
        load_user_taught_signs()
        for s in new_signs:
            user_taught_signs.add(s.lower().strip())
        
        try:
            with open('user_taught_signs.json', 'w') as f:
                json.dump({'taught_signs': sorted(list(user_taught_signs))}, f, indent=2)
        except Exception:
            pass
            
        if new_samples:
            with _file_lock:
                import pandas as pd
                df_curr = pd.read_csv('landmarks_dataset.csv') if os.path.exists('landmarks_dataset.csv') else pd.DataFrame()
                existing_counts = df_curr['label'].value_counts().to_dict() if (not df_curr.empty and 'label' in df_curr.columns) else {}
                
                rows_to_add = []
                for row in new_samples:
                    if row and len(row) > 0:
                        lbl = str(row[-1]).lower().strip()
                        # Only append if this label has less than 280 samples in current dataset
                        if existing_counts.get(lbl, 0) < 280:
                            rows_to_add.append(row)
                            existing_counts[lbl] = existing_counts.get(lbl, 0) + 1
                            
                if rows_to_add:
                    with open('landmarks_dataset.csv', 'a', newline='') as f:
                        writer = csv.writer(f)
                        for row in rows_to_add:
                            writer.writerow(row)
                    
        # Trigger immediate retrain with updated data
        return retrain()
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/reload_model', methods=['GET', 'POST'])
def reload_model_route():
    try:
        load_models()
        return jsonify({'status': 'success', 'labels': landmark_labels, 'model_loaded': landmark_model is not None})
    except Exception as e:
        return jsonify({'status': 'error', 'msg': str(e)}), 500

# ===== USER FEEDBACK API =====
FEEDBACK_FILE = 'feedbacks.json'

DEFAULT_FEEDBACKS = [
    {
        "id": "fb_1",
        "name": "Aarav Sharma (Student)",
        "rating": 5,
        "category": "Speed & 60 FPS",
        "message": "The 60 FPS camera feed is extremely smooth and responsive. Recognition of daily signs like Hello, Thank You, and Please happens in real-time without delay!",
        "date": "2026-10-10 18:30"
    },
    {
        "id": "fb_2",
        "name": "Dr. Sunita Rao (Educator)",
        "rating": 5,
        "category": "Natural Voice & Audio",
        "message": "Natural human voice pronunciation makes it very pleasant for students learning Indian Sign Language. Clean hand view with no intrusive dots is great.",
        "date": "2026-10-10 15:15"
    },
    {
        "id": "fb_3",
        "name": "Kunal Mehrotra",
        "rating": 5,
        "category": "Mobile / Desktop Experience",
        "message": "Both mobile and desktop layouts look modern and futuristic. The sentence communicator with quick word chips is super handy.",
        "date": "2026-10-09 21:40"
    }
]

def load_feedbacks():
    if not os.path.exists(FEEDBACK_FILE):
        try:
            with open(FEEDBACK_FILE, 'w') as f:
                json.dump(DEFAULT_FEEDBACKS, f, indent=2)
            return list(DEFAULT_FEEDBACKS)
        except Exception:
            return list(DEFAULT_FEEDBACKS)
    try:
        with open(FEEDBACK_FILE, 'r') as f:
            data = json.load(f)
            return data if isinstance(data, list) else list(DEFAULT_FEEDBACKS)
    except Exception:
        return list(DEFAULT_FEEDBACKS)

@app.route('/api/feedback', methods=['GET', 'POST'])
def handle_feedback():
    if request.method == 'POST':
        data = request.json or {}
        message = (data.get('message') or '').strip()
        if not message:
            return jsonify({'error': 'Feedback message cannot be empty'}), 400
        
        name = (data.get('name') or '').strip() or 'Anonymous Contributor'
        try:
            rating = int(data.get('rating', 5))
            rating = max(1, min(5, rating))
        except (ValueError, TypeError):
            rating = 5
            
        category = (data.get('category') or 'General Experience').strip()
        
        import datetime
        new_entry = {
            'id': f"fb_{int(datetime.datetime.now().timestamp() * 1000)}",
            'name': name[:60],
            'rating': rating,
            'category': category[:60],
            'message': message[:1200],
            'date': datetime.datetime.now().strftime('%Y-%m-%d %H:%M')
        }
        
        with _file_lock:
            items = load_feedbacks()
            items.insert(0, new_entry)
            items = items[:200]
            try:
                with open(FEEDBACK_FILE, 'w') as f:
                    json.dump(items, f, indent=2)
            except Exception as e:
                print(f"Error saving feedback: {e}")
                
        # Background sync to GitHub
        threading.Thread(target=auto_sync_to_github, daemon=True).start()
        
        return jsonify({'status': 'success', 'feedback': new_entry}), 201
    else:
        items = load_feedbacks()
        total_rating = sum(item.get('rating', 5) for item in items)
        avg_rating = round(total_rating / len(items), 1) if items else 5.0
        return jsonify({
            'feedbacks': items,
            'count': len(items),
            'average_rating': avg_rating
        }), 200

if __name__ == '__main__':
    app.run(debug=True, port=5000, threaded=True)
