# ✋ Indian Sign Language (ISL) Real-Time AI Translator

A high-performance, real-time Indian Sign Language translator capable of recognizing both **Fingerspelling Alphabets (A-Z)** and **Everyday Life Words & Phrases** (Hello, Hey, Everyone, Water, Food, Thank You, Help, Please, Yes, No, Sorry, Friend, Time, Stop, Love) with 99.4% AI accuracy.

---

## ✨ Features
- **41-Class Unified Recognition**: Recognizes all 26 ISL alphabets + 15 common conversational daily words.
- **Ultra-Fast Real-Time Detection**: ~15ms MediaPipe tracking with non-blocking thread-local architecture.
- **Smart Auto-Typing & Speech**: Auto-confirms signs at 30% confidence in ~180ms and speaks whole words aloud using Web Speech API.
- **Multi-Camera Support**: 1-click toggle between Front Selfie Webcam and Back/Rear Camera with auto-orientation.
- **Mobile-Responsive UI**: Mobile-first design with swipeable navigation tabs, responsive 4:3 camera view, and compact prediction display.
- **ISL Dictionary & Visual Guide**: Complete dictionary with English titles, Hindi translations, gesture instructions, and visual chart.
- **Teach AI Mode**: Real-time async webcam capture to teach custom signs and auto-retrain the model in ~2 seconds.

---

## 🚀 Quick Start Guide

### 1. Clone the repository
```bash
git clone <YOUR-REPO-URL>
cd nexoraproject
```

### 2. Set up Python Environment (Python 3.9 - 3.11 recommended)
```bash
python -m venv venv
# On Windows:
.\venv\Scripts\activate
# On Linux/Mac:
source venv/bin/activate
```

### 3. Install Dependencies
```bash
pip install -r requirements.txt
```

### 4. Run the Application
- **Development Mode**:
  ```bash
  python app.py
  ```
- **Production Mode (100+ Concurrent Users)**:
  ```bash
  python run_production.py
  ```
  Or double-click `start_production.bat` on Windows.

Open your browser at `http://localhost:5000`.

---

## 👥 Collaborating with Google Antigravity
If a team member wants to edit this codebase using Google Antigravity:
1. Clone this repository on your computer.
2. Open the folder in **Google Antigravity**.
3. Sign in to Antigravity using **your own Google account**.
4. You can freely prompt, edit, test, and commit code using Antigravity!
