# =============================================================================
# CrisisAI — Voice Agent (Groq Whisper)
# File: ai_service/voice_agent.py
# Captures voice → transcribes via Groq Whisper → sends to triage
# =============================================================================

import os
import sys
import io
import httpx
import asyncio
import json
try:
    import speech_recognition as sr
except Exception:
    sr = None

try:
    from dotenv import load_dotenv
    load_dotenv()
except Exception:
    pass

# Ensure stdout handles UTF-8 safely across all platforms/consoles
if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

load_dotenv()

AI_SERVICE_URL   = os.getenv("AI_SERVICE_URL", "https://crisisai.onrender.com").strip()
INTERNAL_API_KEY = os.getenv("INTERNAL_API_KEY", "crisisai_internal_2024").strip()
GROQ_API_KEY     = os.getenv("GROQ_API_KEY", "").strip()

groq_client = None
if GROQ_API_KEY:
    try:
        from groq import Groq
        groq_client = Groq(api_key=GROQ_API_KEY)
    except Exception as e:
        print(f"⚠️  Error initializing Groq client: {e}")
        groq_client = None

def get_groq_client():
    """Lazily retrieves or initializes Groq client using latest GROQ_API_KEY."""
    global groq_client
    key = os.getenv("GROQ_API_KEY", "").strip()
    if key and (groq_client is None or getattr(groq_client, "api_key", None) != key):
        try:
            from groq import Groq
            groq_client = Groq(api_key=key)
        except Exception as e:
            print(f"⚠️  Failed to init Groq client with key: {e}")
    return groq_client

# =============================================================================
# STEP 1 — CAPTURE VOICE FROM MICROPHONE
# =============================================================================

def capture_voice():
    """Listens to microphone and returns raw audio data."""
    if sr is None:
        print("[VoiceAgent] SpeechRecognition library not available. Using demo transcript.")
        return None
    recognizer = sr.Recognizer()

    try:
        with sr.Microphone() as source:
            print("\n🎙️  Listening... Speak now!")
            recognizer.adjust_for_ambient_noise(source, duration=1)
            try:
                audio = recognizer.listen(source, timeout=10, phrase_time_limit=30)
                print("✅ Audio captured!")
                return audio
            except sr.WaitTimeoutError:
                print("⚠️  No speech detected. Using demo transcript.")
                return None
    except Exception as mic_err:
        print(f"⚠️  Microphone hardware access notice: {mic_err}. Using demo audio/transcript.")
        return None

# =============================================================================
# STEP 2 — TRANSCRIBE VIA GROQ WHISPER
# =============================================================================

def transcribe_with_groq(audio: sr.AudioData) -> str:
    """Sends audio to Groq Whisper for transcription."""
    if audio is None:
        print("⚠️  No audio — using demo transcript.")
        return _demo_transcript()

    client = get_groq_client()
    if client is None:
        print("⚠️  GROQ_API_KEY not configured. Using demo transcript.")
        return _demo_transcript()

    try:
        wav_data = audio.get_wav_data()
        wav_file = io.BytesIO(wav_data)
        wav_file.name = "audio.wav"

        print("📡 Sending to Groq Whisper...")
        transcription = client.audio.transcriptions.create(
            model="whisper-large-v3",
            file=wav_file,
            language="en",
        )
        transcript = transcription.text
        print(f"📝 Transcript: {transcript}")
        return transcript

    except Exception as e:
        print(f"⚠️  Groq Whisper failed: {e}. Using demo transcript.")
        return _demo_transcript()

def transcribe_bytes_with_groq(audio_bytes: bytes, language: str = "en") -> str:
    """Directly transcribes raw WAV bytes using Groq Whisper."""
    client = get_groq_client()
    if not client or not audio_bytes:
        return None

    try:
        wav_file = io.BytesIO(audio_bytes)
        wav_file.name = "audio.wav"
        lang_code = language[:2].lower() if language else "en"
        transcription = client.audio.transcriptions.create(
            model="whisper-large-v3",
            file=wav_file,
            language=lang_code if lang_code in ["en", "hi"] else None,
        )
        return transcription.text
    except Exception as e:
        print(f"⚠️  Groq Whisper direct bytes error: {e}")
        return None

# =============================================================================
# STEP 3 — DEMO TRANSCRIPT (hackathon safety net)
# =============================================================================

def _demo_transcript() -> str:
    """Returns a realistic demo transcript so demo always works."""
    return (
        "Help! There is a massive flood near Sector 12 New Delhi. "
        "Water levels are rising rapidly. At least 50 people are trapped "
        "on rooftops. We need immediate rescue boats and medical teams. "
        "The situation is critical!"
    )

# =============================================================================
# STEP 4 — EXTRACT LOCATION USING GROQ LLM
# =============================================================================

def extract_location(transcript: str) -> dict:
    """Uses Groq LLM to extract location and coordinates from transcript."""
    client = get_groq_client()
    if client is None:
        print("⚠️  GROQ_API_KEY not configured. Using fallback location.")
        return {
            "location_name": "Sector 12 New Delhi",
            "latitude":      28.6139,
            "longitude":     77.2090,
            "reported_by":   "Anonymous",
        }

    try:
        response = client.chat.completions.create(
            model="llama3-8b-8192",
            messages=[
                {
                    "role": "system",
                    "content": """Extract location info from this emergency report.
Return JSON only with these exact fields:
- location_name: string (area/city name)
- latitude: float (best guess for India, default 28.6139)
- longitude: float (best guess for India, default 77.2090)
- reported_by: string (caller name if mentioned, else Anonymous)
Return pure JSON only, no extra text."""
                },
                {
                    "role": "user",
                    "content": transcript
                }
            ],
            response_format={"type": "json_object"},
        )
        result = json.loads(response.choices[0].message.content)
        print(f"📍 Location: {result}")
        return result

    except Exception as e:
        print(f"⚠️  Location extraction failed: {e}. Using defaults.")
        return {
            "location_name": "Sector 12 New Delhi",
            "latitude":      28.6139,
            "longitude":     77.2090,
            "reported_by":   "Anonymous",
        }

# =============================================================================
# STEP 5 — SEND TO AI TRIAGE SERVICE
# =============================================================================

async def send_to_triage(transcript: str, location_data: dict) -> dict:
    """POSTs the voice report to AI service /report-and-triage endpoint."""
    payload = {
        "title":            f"Incident at {location_data.get('location_name', 'Unknown')}",
        "description":      transcript,
        "voice_transcript": transcript,
        "latitude":         location_data.get("latitude",      28.6139),
        "longitude":        location_data.get("longitude",     77.2090),
        "location_name":    location_data.get("location_name", "Unknown"),
        "reported_by":      location_data.get("reported_by",   "Anonymous"),
        "incident_type":    "other",
        "severity":         1,
    }

    async with httpx.AsyncClient(timeout=30) as http:
        try:
            response = await http.post(
                f"{AI_SERVICE_URL}/report-and-triage",
                json=payload,
                headers={"X-Internal-Key": INTERNAL_API_KEY},
            )
            response.raise_for_status()
            result = response.json()
            print(f"\n✅ Triage Complete!")
            print(f"   Severity : {result.get('ai_severity')}/5")
            print(f"   Category : {result.get('ai_category')}")
            print(f"   Notes    : {result.get('ai_notes')}")
            print(f"   Dispatch : {result.get('requires_immediate_dispatch')}")
            return result
        except httpx.RequestError as e:
            print(f"⚠️  Could not reach AI service: {e}")
            return {
                "status": "warning",
                "message": f"Could not reach external AI service at {AI_SERVICE_URL}: {e}",
                "transcript": transcript,
                "location": location_data
            }

# =============================================================================
# FULL VOICE PIPELINE
# =============================================================================

async def run_voice_pipeline():
    """Full pipeline: listen → transcribe → extract → triage."""
    print("\n" + "="*50)
    print("   CrisisAI — Voice Reporting System")
    print("="*50)

    # Step 1 — Capture voice
    audio = capture_voice()

    # Step 2 — Transcribe with Groq Whisper
    transcript = transcribe_with_groq(audio)

    # Step 3 — Extract location
    location_data = extract_location(transcript)

    # Step 4 — Send to triage
    result = await send_to_triage(transcript, location_data)

    return result

# =============================================================================
# RUN STANDALONE
# =============================================================================

if __name__ == "__main__":
    asyncio.run(run_voice_pipeline())
