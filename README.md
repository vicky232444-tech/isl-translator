# Indian Sign Language (ISL) Real-Time Translator

**Course:** B.Tech 1st Year — Computer Science & Engineering (`CSE/1st year`)  
**Lab:** Innovation & Design Thinking Lab (`AID151`) | **Session:** 2026–2027  
**Institution:** Greater Noida Institute of Technology Engg. Institute, Greater Noida (Affiliated to Dr. A.P.J. Abdul Kalam Technical University, Lucknow)  
**Project Mentor:** Mrs. Vivekta Singh (Assistant Professor, Department of Applied Sciences)  
**Team:** Team Nexora

---

## Live Interactive Showcase & Web Application
- **GitHub Pages Interactive Showcase:** https://vicky232444-tech.github.io/isl-translator/
- **Live Cloud Application (Render):** https://isl-translator-2oso.onrender.com
- **Project Report (25 Pages + QR Appendix):** [`Indian_Sign_Language_Translator_Project_Report.pdf`](./Indian_Sign_Language_Translator_Project_Report.pdf)
- **GitHub QR Printout:** [`GitHub_Repository_QR_Code.png`](./GitHub_Repository_QR_Code.png) | [`GitHub_QR_Printout_Page.pdf`](./GitHub_QR_Printout_Page.pdf)

---

## Project Overview
Communication between Deaf citizens who use **Indian Sign Language (ISL)** as their primary language (~18 million severe/profound deaf citizens and ~63 million people with hearing impairment in India) and hearing people remains difficult at everyday counters such as retail shops, hospitals, clinics, banks, and government offices. Certified ISL interpreters are scarce (~300–500 nationwide), and existing glove-based or offline CNN prototypes require expensive hardware or fail to support real-time two-way conversations.

**Indian Sign Language Translator** solves this gap with a **webcam-only, privacy-first, real-time two-way system** running in a standard web browser. Using **MediaPipe** hand, pose, and face landmark extraction coupled with a **60-class landmark classifier** (covering numbers `1–9`, fingerspelling alphabets `A–Z`, and 25 conversational words), confidence gating, English/Hindi voice synthesis, a two-way hearing reply panel, and **Teach-the-AI** live sign learning, conversations flow naturally in both directions without specialized hardware.

---

## System Architecture & Module Mapping
| Layer / Module | Component / File | Function & Role |
| :--- | :--- | :--- |
| **Video Input** | Browser WebRTC (`static/script.js`) | Captures live front/back camera frames on laptop or mobile |
| **Landmark Extraction** | MediaPipe (`hand_landmarker.task` / Solutions API) | Extracts 21-keypoint hand geometry invariant to skin tone & background |
| **Primary Classifier** | `landmark_model.pkl` + `landmark_labels.json` | 60-class real-time classifier (`1–9`, `A–Z`, + 25 daily words) |
| **Image Model Fallback** | `isl_model.h5` + `labels.json` | CNN model support for static alphabet signs (`A–Z`) |
| **Two-Way Voice & Triage** | `ai_service/voice_agent.py` | Voice-to-text reply loop (Groq Whisper / Web Speech API) & audio captions |
| **Teach-the-AI Engine** | `app.py` (`/teach` & `user_taught_signs.json`) | Records user custom gestures and retrains classifier in ~2 seconds |
| **Backend & WSGI Server** | `app.py` + `run_production.py` | Flask REST API served over multi-threaded Waitress WSGI server |
| **Web Frontend & PWA** | `templates/index.html`, `static/style.css`, `static/manifest.json` | Responsive translator, two-way mode, dictionary (`static/dict/`, `static/words/`) & bilingual EN/HI UI |

---

## Key Features
- **Zero-Hardware Camera Translation:** Runs on any ordinary laptop webcam or smartphone camera (1-click Front/Rear camera toggle).
- **60-Class Recognition + Custom Sign Learning:** Recognizes numbers (`1–9`), alphabets (`A–Z`), and 25 everyday ISL words (`hello`, `help`, `water`, `food`, `thank_you`, `please`, `sorry`, `yes`, `no`, `hospital`, `doctor`, etc.), plus live **Teach-the-AI** expansion.
- **Two-Way Communication (Sign <-> Voice):** Converts signed gestures into text and English/Hindi speech while providing a Voice/Text Reply panel with large high-contrast captions for the Deaf user.
- **Confidence Gating:** Suppresses uncertain predictions instead of outputting misleading words.
- **ISL Dictionary & Video Learning:** Built-in visual reference cards (`static/dict/`, `static/words/`) with Hindi & English translations.

---

## Repository Contents
- `Indian_Sign_Language_Translator_Project_Report.pdf` — Complete 25-page AID151 project report with GitHub QR code attached as the final page.
- `GitHub_QR_Printout_Page.pdf` / `GitHub_Repository_QR_Code.png` — Printable GitHub repository QR code sheet.
- `ISL_Translator_Final_Presentation.pptx` — Project presentation deck.
- `ISL_15Min_Presentation_and_Viva_Guide.pdf` — Viva defense and presentation guide.
- `index.html` — Static interactive GitHub Pages showcase & ISL simulator.
- `app.py`, `run_production.py`, `ai_service/`, `templates/`, `static/` — Complete Flask application, models, and frontend assets.

---

## Quick Start Guide
```bash
# 1. Clone the repository
git clone https://github.com/vicky232444-tech/isl-translator.git
cd isl-translator

# 2. Create and activate Python virtual environment (Python 3.9 - 3.11)
python -m venv venv
# Windows:
.\venv\Scripts\activate
# Linux/Mac:
source venv/bin/activate

# 3. Install dependencies and start server
pip install -r requirements.txt
python run_production.py
```
Open `http://localhost:5000` in your browser.

---

## Team Members (Team Nexora — CSE 1st Year)
| S.No. | Name | Class Roll No. | University Roll No. | Branch / Year |
| :---: | :--- | :---: | :---: | :---: |
| 1 | **Neha Rajput** | `34` | `2601929` | CSE / 1st Year |
| 2 | **Aryan Singh** | `18` | `2602027` | CSE / 1st Year |
| 3 | **Shalini Chaudhary** | `51` | `2600646` | CSE / 1st Year |
| 4 | **Neha Kumari** | `33` | `2602365` | CSE / 1st Year |
| 5 | **Pravin Kumar Mishra** | `40` | `2600639` | CSE / 1st Year |
| 6 | **Saket Pandey** | `47` | `2600652` | CSE / 1st Year |
