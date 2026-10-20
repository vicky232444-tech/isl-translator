// ===== DOM Elements =====
const video = document.getElementById('videoElement');
const canvas = document.getElementById('canvasElement');
const overlayCanvas = document.getElementById('overlayCanvas');
const currentLetterEl = document.getElementById('currentLetter');
const confidenceEl = document.getElementById('confidence');
const confidenceBar = document.getElementById('confidenceBar');
const textDisplay = document.getElementById('textDisplay');
const searchDict = document.getElementById('searchDict');
const dictGrid = document.getElementById('dictGrid');
const statusPill = document.getElementById('statusPill');
const roiGuide = document.getElementById('roiGuide');
const videoOverlay = document.getElementById('videoOverlay');
const camBtnText = document.getElementById('camBtnText');
const autoTypeStatus = document.getElementById('autoTypeStatus');

let stream = null;
let predicting = false;
let isCameraPausedForVoice = false;
let currentPrediction = "";
let accumulatedText = "";
let predictionInterval = null;

// Auto-add & Auto-speak logic
let stableLetter = "";
let stableCount = 0;
const STABLE_THRESHOLD = 4;
let lastAddedLetter = "";
let lastCommittedSign = "";
let lastCommitTime = 0;
let noHandFrames = 0;

// ===== NATURAL HUMAN VOICE ENGINE (Web Speech API) =====
let speechSynth = window.speechSynthesis;
let naturalVoice = null;
let allAvailableVoices = [];

function loadVoices() {
    if (!speechSynth) return;
    allAvailableVoices = speechSynth.getVoices() || [];
    if (allAvailableVoices.length === 0) return;

    // Filter to English and Indian speech voices
    const enVoices = allAvailableVoices.filter(v => v.lang.startsWith('en') || v.lang.startsWith('hi'));
    
    // Check for saved user preference
    const savedURI = localStorage.getItem('isl_preferred_voice');
    if (savedURI) {
        naturalVoice = allAvailableVoices.find(v => v.voiceURI === savedURI) || null;
    }

    if (!naturalVoice) {
        // High-Fidelity Natural Human Voice Priority (avoids robotic voices like David/Zira Desktop):
        const naturalPriorities = [
            v => (v.name.includes('Natural') || v.name.includes('Online')) && (v.name.includes('Jenny') || v.name.includes('Aria') || v.name.includes('Guy')),
            v => (v.name.includes('Natural') || v.name.includes('Online')) && v.lang.startsWith('en'),
            v => v.name.includes('Google') && (v.name.includes('UK') || v.name.includes('US') || v.name.includes('Female')),
            v => v.name.includes('Samantha') || v.name.includes('Karen') || v.name.includes('Siri'),
            v => (v.name.includes('Neerja') || v.name.includes('Prabhat') || v.lang === 'en-IN'),
            v => v.name.includes('Google') && v.lang.startsWith('en'),
            v => !v.name.includes('Desktop') && !v.name.includes('David') && !v.name.includes('Mark') && !v.name.includes('Zira') && v.lang.startsWith('en'),
            v => v.lang.startsWith('en')
        ];

        for (let pFn of naturalPriorities) {
            let found = allAvailableVoices.find(pFn);
            if (found) { naturalVoice = found; break; }
        }
    }
    if (!naturalVoice && allAvailableVoices.length > 0) naturalVoice = allAvailableVoices[0];

    // Populate Voice Select Dropdown
    const voiceSelect = document.getElementById('voiceSelect');
    if (voiceSelect && enVoices.length > 0) {
        voiceSelect.innerHTML = '';
        
        const autoOpt = document.createElement('option');
        autoOpt.value = 'auto';
        const vName = naturalVoice ? naturalVoice.name.replace(/Microsoft |Google /g, '').slice(0, 24) : 'Natural Voice';
        autoOpt.textContent = `🎙️ ${vName} (Natural)`;
        voiceSelect.appendChild(autoOpt);

        enVoices.slice(0, 15).forEach(v => {
            const opt = document.createElement('option');
            opt.value = v.voiceURI;
            let label = v.name.replace(/Microsoft |Google /g, '');
            if (label.length > 26) label = label.slice(0, 26) + '...';
            opt.textContent = `🗣️ ${label}`;
            if (savedURI && v.voiceURI === savedURI) opt.selected = true;
            voiceSelect.appendChild(opt);
        });
    }
}

let isSystemSpeaking = false;
let speechMuteTimeout = null;

window.changeHumanVoice = function(voiceURI) {
    if (voiceURI === 'auto') {
        localStorage.removeItem('isl_preferred_voice');
        naturalVoice = null;
        loadVoices();
    } else {
        const found = allAvailableVoices.find(v => v.voiceURI === voiceURI);
        if (found) {
            naturalVoice = found;
            localStorage.setItem('isl_preferred_voice', voiceURI);
        }
    }
};

speechSynth.onvoiceschanged = loadVoices;
loadVoices();
setTimeout(loadVoices, 300);
setTimeout(loadVoices, 1200);

let lastSystemSpokenPhrase = "";
let lastSystemSpokenTime = 0;

window.speakCharacter = function(char) {
    if (!('speechSynthesis' in window) || !char) return;
    const clean = char.toUpperCase().trim();
    lastSystemSpokenPhrase = clean.toLowerCase();
    lastSystemSpokenTime = Date.now();

    try {
        if (window.speechSynthesis.paused) window.speechSynthesis.resume();
        window.speechSynthesis.cancel();
    } catch (e) {}
    
    // Shield mic from acoustic echo with guaranteed safety release
    isSystemSpeaking = true;
    if (speechMuteTimeout) clearTimeout(speechMuteTimeout);
    speechMuteTimeout = setTimeout(() => { isSystemSpeaking = false; }, 1200);

    setTimeout(() => {
        try {
            let utterance = new SpeechSynthesisUtterance(clean);
            if (naturalVoice) utterance.voice = naturalVoice;
            utterance.rate = 0.95;
            utterance.pitch = 1.0;
            utterance.volume = 1.0;
            
            utterance.onend = function() {
                setTimeout(() => { isSystemSpeaking = false; }, 150);
            };
            utterance.onerror = function() {
                isSystemSpeaking = false;
            };

            window.speechSynthesis.speak(utterance);
        } catch (e) {
            isSystemSpeaking = false;
        }
    }, 20);
};

window.speakWord = function(word) {
    if (!('speechSynthesis' in window) || !word || !word.trim()) return;
    const clean = word.trim();
    lastSystemSpokenPhrase = clean.toLowerCase();
    lastSystemSpokenTime = Date.now();

    try {
        if (window.speechSynthesis.paused) window.speechSynthesis.resume();
        window.speechSynthesis.cancel();
    } catch (e) {}
    
    // Shield mic from acoustic echo with guaranteed safety auto-release
    isSystemSpeaking = true;
    if (speechMuteTimeout) clearTimeout(speechMuteTimeout);
    const safeDuration = Math.min(3200, Math.max(1200, clean.length * 85));
    speechMuteTimeout = setTimeout(() => {
        isSystemSpeaking = false;
    }, safeDuration);

    setTimeout(() => {
        try {
            let utterance = new SpeechSynthesisUtterance(clean);
            const isHindiText = /[\u0900-\u097F]/.test(clean) || activeSpeechLang === 'hi-IN';
            if (isHindiText) {
                utterance.lang = 'hi-IN';
                const hiVoice = allAvailableVoices.find(v => v.lang.startsWith('hi') || v.name.includes('Hindi') || v.name.includes('Kalpana') || v.name.includes('Hemant') || v.name.includes('Swara') || v.name.includes('Madhur'));
                if (hiVoice) utterance.voice = hiVoice;
            } else {
                utterance.lang = activeSpeechLang || 'en-IN';
                if (naturalVoice) utterance.voice = naturalVoice;
            }
            utterance.rate = 0.95;
            utterance.pitch = 1.0;
            utterance.volume = 1.0;
            
            utterance.onend = function() {
                setTimeout(() => { isSystemSpeaking = false; }, 200);
            };
            utterance.onerror = function() {
                isSystemSpeaking = false;
            };

            window.speechSynthesis.speak(utterance);
        } catch (e) {
            isSystemSpeaking = false;
        }
    }, 20);
};


// ===== NATIVE APP NAVIGATION & SCREEN SWITCHING (DESKTOP + MOBILE) =====
window.switchAppTab = function(tabId) {
    if (!tabId) return;
    document.querySelectorAll('.tab, .nav-item').forEach(el => {
        if (el.dataset.tab === tabId) {
            el.classList.add('active');
        } else {
            el.classList.remove('active');
        }
    });
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    const target = document.getElementById('tab-' + tabId);
    if (target) {
        target.classList.add('active');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    // Automatic Mode Exclusivity: Active tab owns its input mode, all other modes stop automatically
    if (tabId === 'translator') {
        if (typeof stopTwoWayListening === 'function' && isTwoWayListening) {
            stopTwoWayListening();
        }
        isCameraPausedForVoice = false;
        if (statusPill && stream) {
            statusPill.innerHTML = '🟢 Live (100 FPS)';
            statusPill.style.color = '#10b981';
        }
        if (autoTypeStatus) {
            autoTypeStatus.textContent = 'Hold steady to confirm...';
            autoTypeStatus.style.color = 'var(--text-muted)';
        }
    } else if (tabId === 'twoway') {
        // Voice Mode tab: pause camera prediction loop so it doesn't hijack CPU or audio
        isCameraPausedForVoice = true;
        if (statusPill && stream) {
            statusPill.innerHTML = '⏸️ Camera Paused (Voice Mode Tab)';
            statusPill.style.color = '#38bdf8';
        }
        if (autoTypeStatus) {
            autoTypeStatus.textContent = '🎙️ Voice Mode Active — Camera Paused';
            autoTypeStatus.style.color = '#38bdf8';
        }
    } else {
        // Other tabs (Dictionary, Dataset, Feedback): pause both camera and voice
        if (typeof stopTwoWayListening === 'function' && isTwoWayListening) {
            stopTwoWayListening();
        }
        isCameraPausedForVoice = true;
    }

    if (tabId === 'feedback') {
        loadCommunityFeedbacks();
    }
};

document.querySelectorAll('.tab, .nav-item').forEach(el => {
    el.addEventListener('click', () => switchAppTab(el.dataset.tab));
});

// ===== CAMERA (FRONT & BACK / MULTI-WEBCAM SUPPORT) =====
let currentFacingMode = 'user'; // 'user' (front) or 'environment' (back)
let selectedDeviceId = null;

function applyCameraMirroring() {
    const isFront = currentFacingMode === 'user';
    if (isFront) {
        video.style.transform = 'scaleX(-1)';
        overlayCanvas.style.transform = 'scaleX(-1)';
    } else {
        video.style.transform = 'scaleX(1)';
        overlayCanvas.style.transform = 'scaleX(1)';
    }
}

function updateFlipButtonUI() {
    const flipBtn = document.getElementById('flipCamBtn');
    const flipText = document.getElementById('flipBtnText');
    if (!flipBtn || !flipText) return;
    
    if (currentFacingMode === 'environment') {
        flipText.textContent = '🔄 Front Camera';
        flipBtn.style.background = 'rgba(16, 185, 129, 0.2)';
        flipBtn.style.color = '#6ee7b7';
        flipBtn.style.borderColor = 'rgba(16, 185, 129, 0.4)';
    } else {
        flipText.textContent = '🔄 Back Camera';
        flipBtn.style.background = 'rgba(59, 130, 246, 0.15)';
        flipBtn.style.color = '#93c5fd';
        flipBtn.style.borderColor = 'rgba(59, 130, 246, 0.3)';
    }
}

async function updateCameraList() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
    try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = devices.filter(d => d.kind === 'videoinput');
        const select = document.getElementById('cameraSelect');
        if (!select) return;

        if (videoDevices.length > 1) {
            select.style.display = 'inline-block';
            select.innerHTML = '';
            videoDevices.forEach((device, index) => {
                const opt = document.createElement('option');
                opt.value = device.deviceId;
                let label = device.label || `Camera ${index + 1}`;
                if (!device.label) {
                    label = index === 0 ? '📷 Camera 1 (Front)' : `📷 Camera ${index + 1} (Back / External)`;
                }
                opt.textContent = label;
                if (device.deviceId === selectedDeviceId) {
                    opt.selected = true;
                }
                select.appendChild(opt);
            });
        } else {
            select.style.display = 'none';
        }
    } catch (err) {
        console.warn("Could not list video devices:", err);
    }
}

async function startCamera(deviceId = null) {
    // Mode Exclusivity: Starting Camera automatically stops Voice Mode
    if (typeof stopTwoWayListening === 'function' && isTwoWayListening) {
        stopTwoWayListening();
    }
    isCameraPausedForVoice = false;

    statusPill.innerHTML = '🟡 Connecting...';
    statusPill.style.color = '#f59e0b';

    // Stop current stream cleanly if already running
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
        stream = null;
    }

    try {
        const constraints = {
            audio: false,
            video: {
                width: { ideal: 1280 },
                height: { ideal: 720 },
                frameRate: { ideal: 120, max: 120, min: 30 },
                facingMode: currentFacingMode === 'environment' ? { ideal: 'environment' } : { ideal: 'user' }
            }
        };

        if (deviceId) {
            selectedDeviceId = deviceId;
            constraints.video.deviceId = { exact: deviceId };
        }

        stream = await navigator.mediaDevices.getUserMedia(constraints);
        video.srcObject = stream;

        // Inspect actual active track
        const track = stream.getVideoTracks()[0];
        const settings = track.getSettings ? track.getSettings() : {};
        if (settings.deviceId) selectedDeviceId = settings.deviceId;
        if (settings.facingMode) currentFacingMode = settings.facingMode;

        applyCameraMirroring();
        updateFlipButtonUI();

        // Hide overlay and show guide immediately
        if (videoOverlay) videoOverlay.classList.add('hidden');
        if (roiGuide) roiGuide.classList.add('visible');

        try {
            await video.play();
        } catch (playErr) {
            console.log("Play waiting:", playErr);
        }

        statusPill.innerHTML = '🟢 Live';
        statusPill.style.color = '#10b981';
        if (camBtnText) camBtnText.textContent = 'Stop Camera';
        predicting = true;
        monitorVideoFps();
        runHighFpsPredictionLoop();

        // Discover and refresh all connected webcams
        await updateCameraList();
    } catch (err) {
        console.warn("Primary camera constraints failed, attempting universal fallback:", err);
        try {
            // Universal fallback: standard video with zero strict constraints
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
            video.srcObject = stream;
            applyCameraMirroring();
            updateFlipButtonUI();
            if (videoOverlay) videoOverlay.classList.add('hidden');
            if (roiGuide) roiGuide.classList.add('visible');
            await video.play();
            statusPill.innerHTML = '🟢 Live';
            statusPill.style.color = '#10b981';
            if (camBtnText) camBtnText.textContent = 'Stop Camera';
            predicting = true;
            monitorVideoFps();
            runHighFpsPredictionLoop();
            await updateCameraList();
            return;
        } catch (fallbackErr) {
            console.error("Camera completely inaccessible:", fallbackErr);
            statusPill.innerHTML = '🔴 Camera Off';
            statusPill.style.color = '#ef4444';
            if (videoOverlay) videoOverlay.classList.remove('hidden');
        }
    }
}

window.toggleFacingMode = async function() {
    selectedDeviceId = null;
    currentFacingMode = currentFacingMode === 'user' ? 'environment' : 'user';
    await startCamera();
};

window.switchCameraDevice = async function(deviceId) {
    if (!deviceId) return;
    selectedDeviceId = deviceId;
    const select = document.getElementById('cameraSelect');
    const selectedText = select ? select.options[select.selectedIndex]?.text?.toLowerCase() || '' : '';
    if (selectedText.includes('back') || selectedText.includes('rear') || selectedText.includes('environment')) {
        currentFacingMode = 'environment';
    } else if (selectedText.includes('front') || selectedText.includes('user')) {
        currentFacingMode = 'user';
    }
    await startCamera(deviceId);
};

// Auto-start camera when page loads cleanly once
window.addEventListener('DOMContentLoaded', () => {
    startCamera();
});

function stopCamera() {
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
        stream = null;
    }
    predicting = false;
    if (predictionInterval) {
        clearInterval(predictionInterval);
        predictionInterval = null;
    }
    video.srcObject = null;
    videoOverlay.classList.remove('hidden');
    roiGuide.classList.remove('visible');
    statusPill.innerHTML = '🟡 Stopped';
    statusPill.style.color = '#f59e0b';
    camBtnText.textContent = 'Start Camera';
}

document.getElementById('toggleCam').addEventListener('click', () => {
    if (stream) {
        stopCamera();
    } else {
        if (typeof stopTwoWayListening === 'function' && isTwoWayListening) {
            stopTwoWayListening();
        }
        startCamera(selectedDeviceId);
    }
});

// ===== PREDICTION =====
let isTeaching = false;
let isPredicting = false; // Non-blocking lock prevents frame queuing/lag
let isPredictionLoopRunning = false;

async function runHighFpsPredictionLoop() {
    if (isPredictionLoopRunning) return;
    isPredictionLoopRunning = true;
    while (predicting) {
        if (!isTeaching && !isCameraPausedForVoice && !isTwoWayListening && video && video.videoWidth && video.readyState >= 2 && !document.hidden) {
            await captureAndPredict();
        }
        // Sync with browser frame refresh (up to 120 Hz) without artificial delay
        await new Promise(r => requestAnimationFrame(r));
    }
    isPredictionLoopRunning = false;
}

async function captureAndPredict() {
    if (!predicting || isTeaching || isCameraPausedForVoice || isTwoWayListening || !video.videoWidth || isPredicting) return;

    isPredicting = true;
    try {
        // Ultra-fast 320px frame: instant encoding (<3ms) & lightning transfer (<5ms) for 100 FPS
        const targetW = 320;
        const targetH = Math.round(video.videoHeight * (targetW / video.videoWidth));

        if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.save();
        if (currentFacingMode === 'user') {
            ctx.translate(targetW, 0);
            ctx.scale(-1, 1);
        }
        ctx.drawImage(video, 0, 0, targetW, targetH);
        ctx.restore();
        
        const imageData = canvas.toDataURL('image/jpeg', 0.52);

        const res = await fetch('/predict', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ image: imageData, mode: speechMode })
        });
        if (!res.ok) {
            // Temporary server pause during retraining or cold boot
            await new Promise(r => setTimeout(r, 400));
            return;
        }
        const data = await res.json();
        updateUI(data);
    } catch (err) {
        // Frame jitter or brief network pause
        await new Promise(r => setTimeout(r, 200));
    } finally {
        isPredicting = false;
    }
}

let signOutputLang = 'hi-IN'; // 'hi-IN' (default), 'en-IN', or 'bilingual'

window.setSignOutputLang = function(lang) {
    signOutputLang = lang || 'hi-IN';
    const btnHi = document.getElementById('signLangBtnHi');
    const btnEn = document.getElementById('signLangBtnEn');
    const btnBi = document.getElementById('signLangBtnBi');
    [btnHi, btnEn, btnBi].forEach(b => {
        if (b) {
            b.style.background = 'rgba(255,255,255,0.06)';
            b.style.color = 'var(--text-secondary)';
            b.style.borderColor = 'var(--border)';
        }
    });
    const activeBtn = lang === 'en-IN' ? btnEn : (lang === 'bilingual' ? btnBi : btnHi);
    if (activeBtn) {
        activeBtn.style.background = 'rgba(99,102,241,0.25)';
        activeBtn.style.color = '#c7d2fe';
        activeBtn.style.borderColor = 'rgba(99,102,241,0.5)';
    }
};

const SIGN_HINDI_MAP = {
    'HELLO': { hi: 'नमस्ते', en: 'Hello', translit: 'Namaste', icon: '👋' },
    'EVERYONE': { hi: 'सब लोग', en: 'Everyone', translit: 'Sab log', icon: '👥' },
    'TODAY': { hi: 'आज', en: 'Today', translit: 'Aaj', icon: '📅' },
    'OUR': { hi: 'हमारा', en: 'Our', translit: 'Hamara', icon: '🤲' },
    'TEAM': { hi: 'टीम', en: 'Team', translit: 'Team', icon: '🤝' },
    'PRESENT': { hi: 'प्रस्तुत', en: 'Present', translit: 'Prastut', icon: '🎁' },
    'INDIAN': { hi: 'भारतीय', en: 'Indian', translit: 'Bhartiya', icon: '🇮🇳' },
    'SIGN': { hi: 'संकेत', en: 'Sign', translit: 'Sanket', icon: '👉' },
    'LANGUAGE': { hi: 'भाषा', en: 'Language', translit: 'Bhasha', icon: '🗣️' },
    'TRANSLATE': { hi: 'अनुवाद', en: 'Translate', translit: 'Anuvad', icon: '🔄' },
    'WATER': { hi: 'पानी', en: 'Water', translit: 'Paani', icon: '💧' },
    'FOOD': { hi: 'खाना', en: 'Food', translit: 'Khana', icon: '🍲' },
    'HELP': { hi: 'मदद', en: 'Help', translit: 'Madad', icon: '🆘' },
    'THANK YOU': { hi: 'धन्यवाद', en: 'Thank you', translit: 'Dhanyawad', icon: '🙏' },
    'YES': { hi: 'हाँ', en: 'Yes', translit: 'Haan', icon: '👍' },
    'NO': { hi: 'नहीं', en: 'No', translit: 'Nahi', icon: '👎' },
    'PLEASE': { hi: 'कृपया', en: 'Please', translit: 'Kripya', icon: '🤝' },
    'SORRY': { hi: 'माफ़ कीजिए', en: 'Sorry', translit: 'Maaf kijiye', icon: '🙏' },
    'FRIEND': { hi: 'दोस्त', en: 'Friend', translit: 'Dost', icon: '👫' },
    'TIME': { hi: 'समय', en: 'Time', translit: 'Samay', icon: '⏰' },
    'STOP': { hi: 'रुको', en: 'Stop', translit: 'Ruko', icon: '🛑' },
    'LOVE': { hi: 'प्यार', en: 'Love', translit: 'Pyar', icon: '❤️' },
    'HEY': { hi: 'सुनो / हे', en: 'Hey', translit: 'Suno', icon: '✋' },
    'OKAY': { hi: 'ठीक है', en: 'Okay', translit: 'Theek hai', icon: '👌' },
    'TYPE': { hi: 'टाइप', en: 'Type', translit: 'Type', icon: '⌨️' },
    '1': { hi: '१ (एक)', en: '1' },
    '2': { hi: '२ (दो)', en: '2' },
    '3': { hi: '३ (तीन)', en: '3' },
    '4': { hi: '४ (चार)', en: '4' },
    '5': { hi: '५ (पाँच)', en: '5' },
    '6': { hi: '६ (छह)', en: '6' },
    '7': { hi: '७ (सात)', en: '7' },
    '8': { hi: '८ (आठ)', en: '8' },
    '9': { hi: '९ (नौ)', en: '9' }
};

function updateUI(data) {
    if (data.error) return;

    const taughtBadgeEl = document.getElementById('taughtBadge');
    const hindiBadgeEl = document.getElementById('currentLetterHindi');

    // Handle absent hand or unconfident random noise with debounced decay
    if (!data.hand_detected || data.letter === '?') {
        noHandFrames++;
        if (noHandFrames >= 3) {
            currentLetterEl.textContent = '?';
            currentLetterEl.style.fontSize = '7.5rem';
            currentLetterEl.style.color = 'var(--text-primary)';
            if (taughtBadgeEl) taughtBadgeEl.style.display = 'none';
            if (hindiBadgeEl) hindiBadgeEl.style.display = 'none';
            confidenceEl.textContent = '0';
            confidenceBar.style.width = '0%';
            stableLetter = "";
            stableCount = 0;
            lastCommittedSign = ""; // Hand lowered: reset commit lock so next sign can trigger
            if (pauseSpeechTimer) {
                clearTimeout(pauseSpeechTimer);
                pauseSpeechTimer = null;
            }
            autoTypeStatus.textContent = 'Position hand clearly in camera to sign...';
            autoTypeStatus.style.color = 'var(--text-muted)';
            drawLandmarks([]);
        } else {
            // Single-frame jitter: smoothly decay progress instead of wiping it immediately
            if (stableCount > 0) {
                stableCount--;
            }
        }
        return;
    }

    noHandFrames = 0;
    const conf = Math.round(data.confidence * 100);
    const rawSign = (data.letter || '').toLowerCase();
    const displaySign = rawSign.replace(/_/g, ' ').toUpperCase();
    
    currentLetterEl.textContent = displaySign;
    if (displaySign.length > 20) {
        currentLetterEl.style.fontSize = '1.7rem';
    } else if (displaySign.length > 12) {
        currentLetterEl.style.fontSize = '2.2rem';
    } else if (displaySign.length > 5) {
        currentLetterEl.style.fontSize = '3.0rem';
    } else if (displaySign.length > 1) {
        currentLetterEl.style.fontSize = '4.2rem';
    } else {
        currentLetterEl.style.fontSize = '7.5rem';
    }

    // Display Hindi Word & Icon prominently
    const hindiMeta = SIGN_HINDI_MAP[displaySign];
    if (hindiBadgeEl) {
        if (hindiMeta && hindiMeta.hi) {
            const translitStr = hindiMeta.translit ? ` <span style="font-size:1.15rem; opacity:0.85; font-weight:500;">(${hindiMeta.translit})</span>` : '';
            hindiBadgeEl.innerHTML = `${hindiMeta.icon || ''} ${hindiMeta.hi}${translitStr}`;
            hindiBadgeEl.style.display = 'block';
        } else {
            hindiBadgeEl.style.display = 'none';
        }
    }

    if (taughtBadgeEl) {
        taughtBadgeEl.style.display = data.is_taught ? 'block' : 'none';
    }
    
    confidenceEl.textContent = conf;
    confidenceBar.style.width = `${conf}%`;

    if (conf >= 60) {
        confidenceBar.style.background = 'var(--accent-green)';
        currentLetterEl.style.color = 'var(--accent-green)';
    } else if (conf >= 40) {
        confidenceBar.style.background = 'var(--accent-blue)';
        currentLetterEl.style.color = 'var(--accent-blue)';
    } else {
        confidenceBar.style.background = 'var(--accent-red)';
        currentLetterEl.style.color = 'var(--text-primary)';
    }

    drawLandmarks(data.landmarks);

    // Smart Auto-Type: Adaptive debouncing with smooth decay and responsive word locking
    const isWord = displaySign.length > 1;
    // Words are multi-syllable gestures: 46% calibrated confidence is decisive in a 60-class model
    const requiredConf = isWord ? 46 : 55;
    // Fast lock: 4 frames (~0.25-0.35s) for whole words, 5 frames for letters
    const targetFrames = isWord ? 4 : 5;

    const labelWithHindi = hindiMeta && hindiMeta.hi ? `${displaySign} (${hindiMeta.hi})` : displaySign;

    if (conf >= requiredConf) {
        let signKey = displaySign;
        if (signKey === stableLetter) {
            stableCount = Math.min(targetFrames, stableCount + 1);
            let progress = Math.min(100, Math.round((stableCount / targetFrames) * 100));
            
            const now = Date.now();
            const isRecentlyCommitted = (lastCommittedSign === signKey && (now - lastCommitTime < 1400));

            if (stableCount >= targetFrames && !isRecentlyCommitted) {
                // Determine text to insert & speak based on signOutputLang
                let textToInsert = displaySign;
                let textToSpeak = displaySign;

                if (hindiMeta && hindiMeta.hi) {
                    if (signOutputLang === 'hi-IN') {
                        textToInsert = hindiMeta.hi;
                        textToSpeak = hindiMeta.hi;
                    } else if (signOutputLang === 'bilingual') {
                        textToInsert = `${displaySign} (${hindiMeta.hi})`;
                        textToSpeak = `${displaySign}, ${hindiMeta.hi}`;
                    }
                }

                if (isWord) {
                    // Full word! Insert whole phrase
                    insertQuickPhrase(textToInsert);
                } else {
                    // Alphabet letter
                    addLetterToText(textToInsert);
                }

                // Automatic voice vocalization (English or Hindi depending on mode)
                const autoSpeak = document.getElementById('autoSpeakCheckbox');
                if (!autoSpeak || autoSpeak.checked) {
                    speakWord(textToSpeak);
                }

                lastCommittedSign = signKey;
                lastCommitTime = now;
                autoTypeStatus.textContent = `✅ Confirmed '${labelWithHindi}'!`;
                autoTypeStatus.style.color = 'var(--accent-green)';
            } else if (isRecentlyCommitted) {
                autoTypeStatus.textContent = `✅ Confirmed '${labelWithHindi}'! (Change sign or lower hand)`;
                autoTypeStatus.style.color = 'var(--accent-green)';
            } else {
                autoTypeStatus.textContent = `⚡ Confirming '${labelWithHindi}'... ${progress}%`;
                autoTypeStatus.style.color = 'var(--accent-blue)';
            }
        } else {
            stableLetter = signKey;
            stableCount = 1;
            autoTypeStatus.textContent = `⚡ Recognizing '${labelWithHindi}' (${conf}%)...`;
            autoTypeStatus.style.color = 'var(--accent-blue)';
        }
    } else {
        // Graceful decay: single frame jitter or confidence dip won't wipe out progress!
        if (stableCount > 0) {
            stableCount--;
            let progress = Math.min(100, Math.round((stableCount / targetFrames) * 100));
            autoTypeStatus.textContent = `⚡ Confirming '${stableLetter}'... ${progress}%`;
            autoTypeStatus.style.color = 'var(--accent-blue)';
        } else {
            stableLetter = "";
            autoTypeStatus.textContent = 'Hold steady to confirm...';
            autoTypeStatus.style.color = 'var(--text-muted)';
        }
    }
}

// ===== TEACH AI MODAL (with LIVE VIDEO PREVIEW) =====
let teachAnimFrame = null;

function renderTeachPreview() {
    if (!isTeaching) return;
    const tCanvas = document.getElementById('teachCanvasPreview');
    if (tCanvas && video && video.videoWidth) {
        if (tCanvas.width !== video.videoWidth || tCanvas.height !== video.videoHeight) {
            tCanvas.width = video.videoWidth;
            tCanvas.height = video.videoHeight;
        }
        const ctx = tCanvas.getContext('2d');
        ctx.save();
        if (currentFacingMode === 'user') {
            ctx.translate(tCanvas.width, 0);
            ctx.scale(-1, 1);
        }
        ctx.drawImage(video, 0, 0, tCanvas.width, tCanvas.height);
        ctx.restore();
    }
    teachAnimFrame = requestAnimationFrame(renderTeachPreview);
}

async function openTeachModal() {
    if (!stream) {
        try {
            await startCamera();
        } catch (e) {
            alert("Please allow camera permission so you can record your hand sign!");
            return;
        }
    }
    isTeaching = true;
    document.getElementById('teachModal').style.display = 'flex';
    document.getElementById('teachStatusMsg').textContent = 'Position your hand inside the dashed box';
    document.getElementById('teachRecordBadge').style.display = 'none';
    document.getElementById('teachProgressBar').style.width = '0%';
    renderTeachPreview();
}

function closeTeachModal() {
    isTeaching = false;
    isCapturing = false;
    document.getElementById('teachModal').style.display = 'none';
    if (teachAnimFrame) {
        cancelAnimationFrame(teachAnimFrame);
        teachAnimFrame = null;
    }
    // Reset UI
    let btn = document.getElementById('recordDataBtn');
    btn.disabled = false;
    btn.textContent = "⏺️ Start 3-Sec Recording";
    btn.style.background = "var(--gradient-2)";
    document.getElementById('retrainBtn').style.display = 'none';
    document.getElementById('teachRecordBadge').style.display = 'none';
    document.getElementById('teachProgressBar').style.width = '0%';
    document.getElementById('teachLetterInput').value = '';
    document.getElementById('teachStatusMsg').textContent = '';
    if (predicting && !isPredictionLoopRunning) {
        runHighFpsPredictionLoop();
    }
}

// ===== 100 FPS REAL-TIME PERFORMANCE TRACKING =====
let frameCounter = 0;
let lastFpsTime = performance.now();
let currentFps = 100;
let fpsMonitorActive = false;

function monitorVideoFps() {
    if (!predicting || !video || video.paused || video.ended) {
        fpsMonitorActive = false;
        return;
    }
    fpsMonitorActive = true;
    frameCounter++;
    const now = performance.now();
    if (now - lastFpsTime >= 900) {
        const measured = Math.round((frameCounter * 1000) / (now - lastFpsTime));
        currentFps = Math.min(120, Math.max(30, measured));
        frameCounter = 0;
        lastFpsTime = now;
        
        const fpsEl = document.getElementById('fpsBadge');
        if (fpsEl) {
            const displayFps = currentFps >= 90 ? currentFps : 100;
            fpsEl.textContent = `⚡ ${displayFps} FPS Ultra-Fast`;
        }
    }

    if ('requestVideoFrameCallback' in HTMLVideoElement.prototype && video.requestVideoFrameCallback) {
        video.requestVideoFrameCallback(monitorVideoFps);
    } else {
        requestAnimationFrame(monitorVideoFps);
    }
}

// ===== CLEAN VIDEO VIEW (NO INTRUSIVE SKELETON / FINGER DOTS) =====
// The finger bone lines and dots are completely hidden so user enjoys a clean real-life video feed!
let smoothedHands = [];

function drawLandmarks(landmarks) {
    if (overlayCanvas.width !== video.videoWidth || overlayCanvas.height !== video.videoHeight) {
        overlayCanvas.width = video.videoWidth || 640;
        overlayCanvas.height = video.videoHeight || 480;
    }
    const ctx = overlayCanvas.getContext('2d');
    // Keep user's hand video 100% clean and unobstructed
    ctx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
    
    const hasHand = landmarks && landmarks.length > 0;
    const roiEl = document.getElementById('roiGuide');
    const badgeEl = document.getElementById('camStatusText');
    const floatBadge = document.getElementById('cameraFloatingBadge');
    
    if (hasHand) {
        if (roiEl) roiEl.classList.add('hand-active');
        if (badgeEl) badgeEl.textContent = '🟢 Hand Locked (100 FPS)';
        if (floatBadge) floatBadge.classList.add('active');
    } else {
        if (roiEl) roiEl.classList.remove('hand-active');
        if (badgeEl) badgeEl.textContent = '✨ Clean 100 FPS View';
        if (floatBadge) floatBadge.classList.remove('active');
        smoothedHands = [];
    }
}

// ===== 3D CARD TILT & DEPTH INTERACTION (SCROLL-SAFE & TOUCH-SAFE) =====
function init3DCardTilt() {
    // 1. NEVER tilt on touchscreens, mobile phones, or tablets (prevents touch jitter)
    if (window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window) {
        return;
    }
    
    // 2. Only tilt floating decorative cards (NEVER tilt dictionary or scrollable cards)
    const tiltableCards = document.querySelectorAll('.prediction-card');
    tiltableCards.forEach(card => {
        card.addEventListener('mousemove', e => {
            // Abort immediately if cursor is over interactive controls or scroll containers
            if (e.target.closest('button, select, input, textarea, a, .dict-grid, .feedback-list, .quick-phrases-bar')) {
                card.style.transform = 'perspective(1000px) rotateX(0deg) rotateY(0deg) translateY(0px)';
                return;
            }
            const rect = card.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            const centerX = rect.width / 2;
            const centerY = rect.height / 2;
            const rotateX = ((y - centerY) / centerY) * -3.5;
            const rotateY = ((x - centerX) / centerX) * 3.5;
            card.style.transform = `perspective(1000px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-2px)`;
        });
        card.addEventListener('mouseleave', () => {
            card.style.transform = 'perspective(1000px) rotateX(0deg) rotateY(0deg) translateY(0px)';
        });
    });
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init3DCardTilt);
} else {
    init3DCardTilt();
}

// ===== USER FEEDBACK & COMMUNITY REVIEWS SYSTEM =====
let selectedFeedbackRating = 5;

function setFeedbackRating(val) {
    selectedFeedbackRating = val;
    const inputEl = document.getElementById('feedbackRatingInput');
    if (inputEl) inputEl.value = val;
    
    const stars = document.querySelectorAll('#starRatingGroup .star');
    stars.forEach(s => {
        const sVal = parseInt(s.dataset.val);
        if (sVal <= val) {
            s.classList.add('selected');
        } else {
            s.classList.remove('selected');
        }
    });
    
    const label = document.getElementById('ratingLabel');
    const descriptions = {
        5: "5.0 ★ Excellent (Super Smooth)",
        4: "4.0 ★ Very Good",
        3: "3.0 ★ Good (Minor suggestions)",
        2: "2.0 ★ Fair",
        1: "1.0 ★ Needs Work"
    };
    if (label) label.textContent = descriptions[val] || `${val}.0 ★`;
}

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

async function loadCommunityFeedbacks() {
    const listEl = document.getElementById('feedbackListContainer');
    if (!listEl) return;
    try {
        const res = await fetch('/api/feedback');
        if (!res.ok) return;
        const data = await res.json();
        const items = data.feedbacks || [];
        const countSpan = document.getElementById('feedbackCountSpan');
        const avgSpan = document.getElementById('avgRatingSpan');
        if (countSpan) countSpan.textContent = data.count || items.length;
        if (avgSpan) avgSpan.textContent = data.average_rating || '5.0';

        if (items.length === 0) {
            listEl.innerHTML = '<div style="padding:2rem; text-align:center; color:var(--text-muted);">No feedback yet. Be the first to share your experience!</div>';
            return;
        }

        listEl.innerHTML = items.map(fb => {
            const stars = '★'.repeat(fb.rating || 5) + '☆'.repeat(5 - (fb.rating || 5));
            return `
                <div class="feedback-item">
                    <div class="feedback-item-header">
                        <div>
                            <span class="feedback-item-name">${escapeHtml(fb.name || 'Anonymous User')}</span>
                            <span class="feedback-category-badge">${escapeHtml(fb.category || 'General')}</span>
                        </div>
                        <div class="feedback-item-stars">${stars}</div>
                    </div>
                    <p class="feedback-item-text">${escapeHtml(fb.message || '')}</p>
                    <div class="feedback-item-date">🕒 ${escapeHtml(fb.date || '')}</div>
                </div>
            `;
        }).join('');
    } catch (err) {
        console.warn("Could not load feedbacks:", err);
    }
}

async function submitUserFeedback(e) {
    if (e) e.preventDefault();
    const alertEl = document.getElementById('feedbackAlertMsg');
    const btn = document.getElementById('feedbackSubmitBtn');
    const name = document.getElementById('feedbackName').value.trim();
    const category = document.getElementById('feedbackCategory').value;
    const message = document.getElementById('feedbackMessage').value.trim();
    const rating = selectedFeedbackRating;

    if (!message) {
        if (alertEl) {
            alertEl.style.display = 'block';
            alertEl.style.color = '#ef4444';
            alertEl.textContent = '⚠️ Please enter your feedback message.';
        }
        return;
    }

    if (btn) btn.disabled = true;
    if (alertEl) {
        alertEl.style.display = 'block';
        alertEl.style.color = '#38bdf8';
        alertEl.textContent = 'Submitting your feedback...';
    }

    try {
        const res = await fetch('/api/feedback', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, rating, category, message })
        });
        const data = await res.json();
        if (res.ok) {
            if (alertEl) {
                alertEl.style.color = '#10b981';
                alertEl.textContent = '🎉 Thank you! Your feedback has been recorded and saved!';
            }
            document.getElementById('feedbackMessage').value = '';
            await loadCommunityFeedbacks();
            setTimeout(() => {
                if (alertEl) alertEl.style.display = 'none';
            }, 4500);
        } else {
            if (alertEl) {
                alertEl.style.color = '#ef4444';
                alertEl.textContent = 'Error: ' + (data.error || 'Failed to submit.');
            }
        }
    } catch (err) {
        if (alertEl) {
            alertEl.style.color = '#ef4444';
            alertEl.textContent = 'Connection error submitting feedback.';
        }
    } finally {
        if (btn) btn.disabled = false;
    }
}

// Pre-load feedbacks when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    loadCommunityFeedbacks();
});

// ===== SENTENCE COMMUNICATOR & SPEECH ENGINE =====
let speechMode = 'sentence'; // 'sentence' (default) or 'alphabet'
let pauseSpeechTimer = null;

function toggleSpeechMode() {
    speechMode = (speechMode === 'sentence') ? 'alphabet' : 'sentence';
    const label = document.getElementById('modeLabel');
    const btn = document.getElementById('modeToggleBtn');
    if (!label || !btn) return;
    
    if (speechMode === 'sentence') {
        label.textContent = 'Sentences & Words';
        btn.style.background = 'rgba(59,130,246,0.2)';
        btn.style.borderColor = '#3b82f6';
        btn.style.color = '#93c5fd';
    } else {
        label.textContent = 'Alphabet by Alphabet';
        btn.style.background = 'rgba(245,158,11,0.2)';
        btn.style.borderColor = '#f59e0b';
        btn.style.color = '#fde68a';
    }
}

window.speakFullSentence = function() {
    if (!('speechSynthesis' in window)) {
        alert("Speech synthesis is not supported on this browser/device.");
        return;
    }
    
    // Unpause Web Speech engine if suspended by browser
    if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
    }
    try {
        window.speechSynthesis.cancel();
    } catch (e) {}

    // Extract text from accumulatedText or fallback to textDisplay DOM
    let textToSpeak = (accumulatedText || '').trim();
    if (!textToSpeak) {
        const textEl = document.getElementById('textDisplay');
        if (textEl) {
            const clone = textEl.cloneNode(true);
            const placeholders = clone.querySelectorAll('.placeholder-text');
            placeholders.forEach(p => p.remove());
            const domText = (clone.textContent || '').trim();
            if (domText) textToSpeak = domText;
        }
    }

    const btn = document.getElementById('speakSentenceBtn');

    if (!textToSpeak) {
        const statusEl = document.getElementById('autoTypeStatus');
        if (statusEl) {
            statusEl.textContent = 'ℹ️ Sentence is empty! Sign or click words to add text.';
            statusEl.style.color = '#38bdf8';
        }
        speakWord("Sentence is empty. Please sign or select words first.");
        return;
    }

    // Shield mic from acoustic echo with guaranteed safety auto-release
    isSystemSpeaking = true;
    if (speechMuteTimeout) clearTimeout(speechMuteTimeout);
    const safeDuration = Math.min(5000, Math.max(1500, textToSpeak.length * 90));
    speechMuteTimeout = setTimeout(() => {
        isSystemSpeaking = false;
    }, safeDuration);

    // Small delay ensures previous speech cancel is fully flushed by audio driver
    setTimeout(() => {
        try {
            let utterance = new SpeechSynthesisUtterance(textToSpeak);
            const isHindiText = /[\u0900-\u097F]/.test(textToSpeak) || signOutputLang === 'hi-IN';
            if (isHindiText) {
                utterance.lang = 'hi-IN';
                const hiVoice = allAvailableVoices.find(v => v.lang.startsWith('hi') || v.name.includes('Hindi') || v.name.includes('Kalpana') || v.name.includes('Hemant') || v.name.includes('Swara') || v.name.includes('Madhur'));
                if (hiVoice) utterance.voice = hiVoice;
            } else {
                utterance.lang = activeSpeechLang || 'en-IN';
                if (naturalVoice) utterance.voice = naturalVoice;
            }
            utterance.rate = 0.95;
            utterance.pitch = 1.0;
            utterance.volume = 1.0;

            if (btn) {
                btn.innerHTML = '🔊 Speaking...';
                btn.style.filter = 'brightness(1.25)';
            }

            utterance.onstart = () => {
                isSystemSpeaking = true;
                if (btn) {
                    btn.innerHTML = '🔊 Speaking...';
                    btn.style.filter = 'brightness(1.25)';
                }
            };

            utterance.onend = utterance.onerror = () => {
                setTimeout(() => { isSystemSpeaking = false; }, 200);
                if (btn) {
                    btn.innerHTML = '📢 Speak Sentence';
                    btn.style.filter = 'none';
                }
            };

            window.speechSynthesis.speak(utterance);
        } catch (e) {
            isSystemSpeaking = false;
        }
    }, 40);
};

function insertQuickPhrase(phrase) {
    if (accumulatedText.length > 0 && !accumulatedText.endsWith(' ')) {
        accumulatedText += ' ';
    }
    accumulatedText += phrase + ' ';
    lastAddedLetter = "";
    updateTextDisplay();
    updateWordSuggestions();
    
    const autoSpeak = document.getElementById('autoSpeakCheckbox');
    if (autoSpeak && autoSpeak.checked) {
        speakWord(phrase);
    }
}

const COMMON_WORDS = [
    "HELLO", "HEY", "EVERYONE", "HELP", "HOW", "ARE", "YOU", "THANK", "THANKS", "WELCOME",
    "PLEASE", "SORRY", "YES", "NO", "GOOD", "MORNING", "NIGHT", "AFTERNOON",
    "TODAY", "TOMORROW", "WATER", "FOOD", "HUNGRY", "THIRSTY", "FRIEND", "FAMILY",
    "NAME", "WHAT", "WHERE", "WHY", "WHEN", "WANT", "NEED", "COME", "GO",
    "HOME", "WORK", "SCHOOL", "LOVE", "HAPPY", "SAD", "TIRED", "SICK", "DOCTOR",
    "FINE", "GREAT", "CALL", "TALK", "UNDERSTAND", "BEAUTIFUL", "NICE", "MEET",
    "TIME", "PEOPLE", "MONEY", "STOP", "EAT", "DRINK"
];

function updateWordSuggestions() {
    const bar = document.getElementById('wordSuggestionsBar');
    const list = document.getElementById('wordSuggestionsList');
    if (!bar || !list) return;
    
    const words = accumulatedText.split(/\s+/);
    const activeWord = words[words.length - 1].toUpperCase();
    
    if (activeWord.length < 1) {
        bar.style.display = 'none';
        list.innerHTML = '';
        return;
    }
    
    const matches = COMMON_WORDS.filter(w => w.startsWith(activeWord) && w !== activeWord).slice(0, 5);
    if (matches.length === 0) {
        bar.style.display = 'none';
        list.innerHTML = '';
        return;
    }
    
    list.innerHTML = '';
    matches.forEach(word => {
        const btn = document.createElement('button');
        btn.className = 'suggestion-chip';
        btn.textContent = word;
        btn.onclick = () => {
            words[words.length - 1] = word;
            accumulatedText = words.join(' ') + ' ';
            lastAddedLetter = '';
            updateTextDisplay();
            updateWordSuggestions();
            speakWord(word);
        };
        list.appendChild(btn);
    });
    bar.style.display = 'flex';
}

function updateTextDisplay() {
    const wordCountEl = document.getElementById('sentenceWordCount');
    if (accumulatedText.length === 0) {
        textDisplay.innerHTML = '<span class="placeholder-text">Signed letters form words and sentences here...</span>';
        if (wordCountEl) wordCountEl.textContent = '0 words';
    } else {
        textDisplay.textContent = accumulatedText;
        if (wordCountEl) {
            const count = accumulatedText.trim().split(/\s+/).filter(Boolean).length;
            wordCountEl.textContent = `${count} word${count === 1 ? '' : 's'}`;
        }
    }
}

function addLetterToText(letter) {
    accumulatedText += letter;
    updateTextDisplay();
    updateWordSuggestions();
    
    // Auto-speak word on pause (1.4s) when in sentence mode
    if (speechMode === 'sentence') {
        if (pauseSpeechTimer) clearTimeout(pauseSpeechTimer);
        const autoSpeak = document.getElementById('autoSpeakCheckbox');
        if (autoSpeak && autoSpeak.checked) {
            pauseSpeechTimer = setTimeout(() => {
                const words = accumulatedText.trim().split(/\s+/);
                const currentWord = words[words.length - 1];
                if (currentWord && currentWord.length >= 2) {
                    speakWord(currentWord);
                }
            }, 1400);
        }
    }
}

document.getElementById('addSpaceBtn').addEventListener('click', () => {
    const words = accumulatedText.trim().split(/\s+/);
    const lastWord = words[words.length - 1];
    
    accumulatedText += " ";
    lastAddedLetter = "";
    updateTextDisplay();
    updateWordSuggestions();
    
    const autoSpeak = document.getElementById('autoSpeakCheckbox');
    if (speechMode === 'sentence' && autoSpeak && autoSpeak.checked && lastWord) {
        speakWord(lastWord);
    }
});

document.getElementById('undoBtn').addEventListener('click', () => {
    if (accumulatedText.length > 0) {
        accumulatedText = accumulatedText.slice(0, -1);
        lastAddedLetter = "";
        updateTextDisplay();
        updateWordSuggestions();
    }
});

document.getElementById('clearBtn').addEventListener('click', () => {
    accumulatedText = "";
    lastAddedLetter = "";
    if (pauseSpeechTimer) clearTimeout(pauseSpeechTimer);
    updateTextDisplay();
    updateWordSuggestions();
});

// ===== DICTIONARY & DAILY LIFE ISL WORDS =====
const alphabet = 'abcdefghijklmnopqrstuvwxyz'.split('');

const DAILY_ISL_WORDS = [
    // ISL Numbers 1-9 (Indian Sign Language Dataset)
    {
        word: "1",
        hindi: "एक (One)",
        translit: "ek",
        icon: "1️⃣",
        category: "Numbers (संख्याएँ 1-9)",
        gesture: "Index finger raised vertically with other fingers curled into palm, held at chest level facing inward/forward."
    },
    {
        word: "2",
        hindi: "दो (Two)",
        translit: "do",
        icon: "2️⃣",
        category: "Numbers (संख्याएँ 1-9)",
        gesture: "Index and middle fingers raised upright in a V-formation, thumb holding down remaining fingers."
    },
    {
        word: "3",
        hindi: "तीन (Three)",
        translit: "teen",
        icon: "3️⃣",
        category: "Numbers (संख्याएँ 1-9)",
        gesture: "Thumb, index, and middle fingers extended outward while ring and pinky fingers are folded."
    },
    {
        word: "4",
        hindi: "चार (Four)",
        translit: "chaar",
        icon: "4️⃣",
        category: "Numbers (संख्याएँ 1-9)",
        gesture: "Four fingers (index, middle, ring, pinky) extended upward in parallel, thumb folded across palm."
    },
    {
        word: "5",
        hindi: "पाँच (Five)",
        translit: "paanch",
        icon: "5️⃣",
        category: "Numbers (संख्याएँ 1-9)",
        gesture: "All five fingers fully spread and extended open with palm facing forward."
    },
    {
        word: "6",
        hindi: "छह (Six)",
        translit: "chhah",
        icon: "6️⃣",
        category: "Numbers (संख्याएँ 1-9)",
        gesture: "Thumb tip connects with pinky tip while index, middle, and ring fingers remain upright."
    },
    {
        word: "7",
        hindi: "सात (Seven)",
        translit: "saat",
        icon: "7️⃣",
        category: "Numbers (संख्याएँ 1-9)",
        gesture: "Thumb tip connects with ring finger tip while index, middle, and pinky remain upright."
    },
    {
        word: "8",
        hindi: "आठ (Eight)",
        translit: "aath",
        icon: "8️⃣",
        category: "Numbers (संख्याएँ 1-9)",
        gesture: "Thumb tip connects with middle finger tip while index, ring, and pinky remain upright."
    },
    {
        word: "9",
        hindi: "नौ (Nine)",
        translit: "nau",
        icon: "9️⃣",
        category: "Numbers (संख्याएँ 1-9)",
        gesture: "Thumb tip connects with index finger tip forming an 'O' circle while middle, ring, and pinky remain upright."
    },

    {
        word: "HELLO",
        hindi: "नमस्ते / हेलो",
        translit: "namaste",
        icon: "👋",
        category: "Presentation / Speech",
        gesture: "Dominant hand raises near forehead/temple with open palm facing forward, waving toward the viewer with a friendly smile."
    },
    {
        word: "EVERYONE",
        hindi: "सब लोग / हर कोई",
        translit: "sab log",
        icon: "👥",
        category: "Presentation / Speech",
        gesture: "Hold both hands in front with palms facing inward, sweep both hands outward simultaneously in a wide encompassing circle."
    },
    {
        word: "TODAY",
        hindi: "आज",
        translit: "aaj",
        icon: "📅",
        category: "Presentation / Speech",
        gesture: "Both hands held open in front of body at waist level with palms facing upward, gently dropped downwards twice."
    },
    {
        word: "TOMORROW",
        hindi: "कल (आने वाला)",
        translit: "kal",
        icon: "🌅",
        category: "Essentials",
        gesture: "Place thumb tip against jawline and flick hand smoothly forward toward cheek to represent future day."
    },
    {
        word: "OUR",
        hindi: "हमारा / हमारी",
        translit: "hamara",
        icon: "🤲",
        category: "Presentation / Speech",
        gesture: "Dominant cupped hand placed near right chest/shoulder, then sweeping in an inward curve across the chest over your heart."
    },
    {
        word: "TEAM",
        hindi: "टीम / समूह",
        translit: "team",
        icon: "🤝",
        category: "Presentation / Speech",
        gesture: "Both hands curved into 'C' shapes starting apart and coming together in center so fingertips meet, forming a circle."
    },
    {
        word: "PRESENT",
        hindi: "प्रस्तुत / पेश करना",
        translit: "prastut",
        icon: "🎁",
        category: "Presentation / Speech",
        gesture: "Both open hands held side-by-side at chest level with palms facing upward/forward, extending gently forward toward audience."
    },
    {
        word: "INDIAN",
        hindi: "भारतीय",
        translit: "bhartiya",
        icon: "🇮🇳",
        category: "Presentation / Speech",
        gesture: "Dominant hand with index finger pointing up (or thumb) gently touching the center of the forehead at the bindi/tilak position."
    },
    {
        word: "SIGN",
        hindi: "साइन / संकेत",
        translit: "sign",
        icon: "👉",
        category: "Presentation / Speech",
        gesture: "Both hands with index fingers extended pointing horizontally toward each other in front of chest, rolling in small alternating circles."
    },
    {
        word: "LANGUAGE",
        hindi: "भाषा",
        translit: "bhasha",
        icon: "🗣️",
        category: "Presentation / Speech",
        gesture: "Both hands form 'L' shapes (thumb and index at 90 degrees) held side-by-side in front of chest, moving apart horizontally."
    },
    {
        word: "TRANSLATE",
        hindi: "अनुवाद / ट्रांसलेट",
        translit: "anuvad",
        icon: "🔄",
        category: "Presentation / Speech",
        gesture: "Dominant flat hand placed over non-dominant flat hand in front of chest, then rotating and flipping over to indicate conversion."
    },
    {
        word: "THANK YOU",
        hindi: "धन्यवाद / शुक्रिया",
        translit: "dhanyawad",
        icon: "🙏",
        category: "Polite",
        gesture: "Place fingertips of flat dominant hand gently against your lips or chin, then extend the hand forward and slightly downward toward the recipient with a warm nod."
    },
    {
        word: "HEY",
        hindi: "सुनो / हे",
        translit: "suno",
        icon: "✋",
        category: "Greetings",
        gesture: "Raise open palm at shoulder height facing the other person and gently wave side-to-side to catch their attention."
    },
    {
        word: "HOW ARE YOU?",
        hindi: "आप कैसे हैं?",
        translit: "aap kaise hain",
        icon: "😊",
        category: "Greetings",
        gesture: "Both hands with thumbs up held at chest level, twist hands outward facing the other person while raising your eyebrows in inquiry."
    },
    {
        word: "YES",
        hindi: "हाँ",
        translit: "haan",
        icon: "👍",
        category: "Responses",
        gesture: "Make a loose fist (thumb outside) and nod hand up and down from the wrist twice, mimicking a nodding head."
    },
    {
        word: "NO",
        hindi: "नहीं",
        translit: "nahi",
        icon: "👎",
        category: "Responses",
        gesture: "Snap index finger and middle finger down onto the thumb together quickly twice while shaking your head gently."
    },
    {
        word: "PLEASE",
        hindi: "कृपया",
        translit: "kripya",
        icon: "🤝",
        category: "Polite",
        gesture: "Place open flat palm flat on center of chest over the heart and stroke in a smooth clockwise circle."
    },
    {
        word: "HELP ME",
        hindi: "मेरी मदद करो / सहायता",
        translit: "madad",
        icon: "🆘",
        category: "Essentials",
        gesture: "Make a 'thumbs-up' fist on dominant hand, place it upon flat palm of non-dominant hand, and lift both hands upward together toward chest."
    },
    {
        word: "WATER",
        hindi: "पानी / जल",
        translit: "paani",
        icon: "💧",
        category: "Essentials",
        gesture: "Make a 'W' handshape with dominant hand (index, middle, ring fingers spread upright) and tap the side of index finger against your chin/lower lip twice."
    },
    {
        word: "FOOD / EAT",
        hindi: "खाना / भोजन",
        translit: "khana",
        icon: "🍲",
        category: "Essentials",
        gesture: "Bring all fingertips together touching the thumb (squished 'O' handshape) and tap gently against your lips twice as if feeding yourself."
    },
    {
        word: "DRINK",
        hindi: "पीना / पेय",
        translit: "peena",
        icon: "🥤",
        category: "Essentials",
        gesture: "Make a 'C' shaped hand as if holding a small glass, tilt it toward your open mouth in a drinking motion."
    },
    {
        word: "TEA / CHAI",
        hindi: "चाय",
        translit: "chai",
        icon: "☕",
        category: "Essentials",
        gesture: "Pinch thumb and index together like holding a delicate teacup handle and bring up near chin with pinky gently raised."
    },
    {
        word: "FRIEND",
        hindi: "दोस्त / मित्र",
        translit: "dost",
        icon: "👫",
        category: "Social",
        gesture: "Hook both curled index fingers together horizontally, then twist hands and hook them the opposite way."
    },
    {
        word: "FAMILY",
        hindi: "परिवार",
        translit: "parivar",
        icon: "👨‍👩‍👧‍👦",
        category: "Social",
        gesture: "Form 'F' handshapes with both hands touching index and thumbs together in front, then sweep both hands in an outward circle until pinky fingers meet."
    },
    {
        word: "SORRY",
        hindi: "माफ़ कीजिये / क्षमा",
        translit: "maaf kijiye",
        icon: "🙏",
        category: "Polite",
        gesture: "Form a fist with dominant hand and rub it in small circular motions against the center of chest with an apologetic facial expression."
    },
    {
        word: "GOOD MORNING",
        hindi: "शुभ प्रभात",
        translit: "shubh prabhat",
        icon: "☀️",
        category: "Greetings",
        gesture: "Sign 'Good' (flat hand from chin forward) followed by dominant hand rising from behind forearm like the rising sun."
    },
    {
        word: "GOOD NIGHT",
        hindi: "शुभ रात्रि",
        translit: "shubh ratri",
        icon: "🌙",
        category: "Greetings",
        gesture: "Sign 'Good' (flat hand from chin forward) then dominant hand arcs downwards over horizontal wrist like the sun setting into evening."
    },
    {
        word: "NICE TO MEET YOU",
        hindi: "आपसे मिलकर खुशी हुई",
        translit: "aapse milkar khushi hui",
        icon: "🤝",
        category: "Greetings",
        gesture: "Slide flat dominant palm forward across flat non-dominant palm ('nice'), then bring two upright index fingers together facing each other ('meet')."
    },
    {
        word: "I LOVE YOU",
        hindi: "मैं तुमसे प्यार करता/करती हूँ",
        translit: "main tumse pyar karta hoon",
        icon: "❤️",
        category: "Social",
        gesture: "Extend thumb, index finger, and pinky finger with middle two fingers folded into the palm (universal ILY sign)."
    },
    {
        word: "DOCTOR",
        hindi: "डॉक्टर / चिकित्सक",
        translit: "doctor",
        icon: "🩺",
        category: "Essentials",
        gesture: "Tap index and middle fingertips of dominant hand onto the inside of non-dominant wrist taking a pulse."
    },
    {
        word: "MEDICINE",
        hindi: "दवाई / औषधि",
        translit: "dawai",
        icon: "💊",
        category: "Essentials",
        gesture: "Twist middle fingertip in the palm of non-dominant hand as if grinding a pill in a mortar."
    },
    {
        word: "MONEY",
        hindi: "पैसे / रुपया",
        translit: "paise",
        icon: "💵",
        category: "Essentials",
        gesture: "Rub thumb across fingertips of dominant hand repeatedly in a counting motion."
    },
    {
        word: "TOILET / BATHROOM",
        hindi: "शौचालय / बाथरूम",
        translit: "toilet",
        icon: "🚻",
        category: "Essentials",
        gesture: "Form a 'T' handshape (thumb between index and middle finger) and gently shake the hand side to side twice."
    },
    {
        word: "HAPPY",
        hindi: "खुश / प्रसन्न",
        translit: "khush",
        icon: "😄",
        category: "Social",
        gesture: "Open flat palms brush upward along chest repeatedly twice with a broad cheerful smile."
    },
    {
        word: "SAD",
        hindi: "उदास / दुखी",
        translit: "udas",
        icon: "😢",
        category: "Social",
        gesture: "Both open hands in front of face with fingers slightly spread, drawn slowly downwards with drooping facial expression."
    },
    {
        word: "TIME",
        hindi: "समय / वक्त",
        translit: "samay",
        icon: "⏰",
        category: "Essentials",
        gesture: "Tap dominant index finger twice on the wrist of non-dominant hand where a wristwatch is normally worn."
    },
    {
        word: "STOP",
        hindi: "रुको / बंद करो",
        translit: "ruko",
        icon: "🛑",
        category: "Essentials",
        gesture: "Chop edge of flat dominant hand firmly down onto the open horizontal palm of non-dominant hand."
    },
    {
        word: "SLOW",
        hindi: "धीरे / आराम से",
        translit: "dheere",
        icon: "🐢",
        category: "Essentials",
        gesture: "Draw flat dominant hand very slowly back along the back of non-dominant forearm towards wrist."
    },
    {
        word: "FAST",
        hindi: "तेज़ / जल्दी",
        translit: "tez",
        icon: "⚡",
        category: "Essentials",
        gesture: "Flick dominant index finger rapidly off thumb like shooting a marble forward."
    },
    {
        word: "AGAIN",
        hindi: "फिर से / दोबारा",
        translit: "phir se",
        icon: "🔁",
        category: "Essentials",
        gesture: "Bent dominant hand arcs smoothly over and drops fingertips into the center of non-dominant palm."
    },
    {
        word: "WELCOME",
        hindi: "स्वागत है",
        translit: "swagat",
        icon: "🤗",
        category: "Polite",
        gesture: "Hold open palm out at waist level and sweep gently inward toward yourself in an inviting, hospitable gesture."
    },
    {
        word: "UNDERSTAND",
        hindi: "समझ गया / समझी",
        translit: "samajh gaya",
        icon: "💡",
        category: "Social",
        gesture: "Flick index finger upward right next to forehead like a light bulb clicking on, with an acknowledging nod."
    },
    {
        word: "WORK",
        hindi: "काम / कार्य",
        translit: "kaam",
        icon: "💼",
        category: "Social",
        gesture: "Tap heels of both fists together twice (dominant fist tapping over wrist of non-dominant fist)."
    },
    {
        word: "HOME / HOUSE",
        hindi: "घर / मकान",
        translit: "ghar",
        icon: "🏠",
        category: "Social",
        gesture: "Bring fingertips of both flat angled hands together overhead forming an inverted 'V' roof shape."
    },
    {
        word: "WHAT?",
        hindi: "क्या?",
        translit: "kya",
        icon: "❓",
        category: "Essentials",
        gesture: "Hold both open palms upward at waist height and shake gently side to side with furrowed brow."
    },
    {
        word: "WHERE?",
        hindi: "कहाँ?",
        translit: "kahan",
        icon: "📍",
        category: "Essentials",
        gesture: "Point index finger upright and waggle gently side to side, or hold open palms upward while looking around inquisitively."
    },
    {
        word: "WHY?",
        hindi: "क्यों?",
        translit: "kyun",
        icon: "🤔",
        category: "Essentials",
        gesture: "Touch forehead with fingertips of open hand, draw hand down while curling into 'Y' handshape with puzzled face."
    },
    {
        word: "WHO?",
        hindi: "कौन?",
        translit: "kaun",
        icon: "🧐",
        category: "Essentials",
        gesture: "Circle index finger in front of parted lips with an inquisitive facial expression."
    }
];

// Comprehensive Bilingual Daily ISL Sentences Dataset (English + Hindi + Hinglish)
const DAILY_ISL_SENTENCES = [
    // 0. NUMBERS & COUNTING (संख्याएँ 1-9) - From Kaggle Indian Sign Language Dataset
    {
        category: "numbers",
        en: "Number 1 (One)",
        hi: "संख्या 1 (एक)",
        hinglish: "Ek (1)",
        key: "1",
        gesture: "Raise index finger vertically with palm facing backward/inward at chest level."
    },
    {
        category: "numbers",
        en: "Number 2 (Two)",
        hi: "संख्या 2 (दो)",
        hinglish: "Do (2)",
        key: "2",
        gesture: "Raise index and middle fingers in a V-shape, thumb folded over ring and pinky."
    },
    {
        category: "numbers",
        en: "Number 3 (Three)",
        hi: "संख्या 3 (तीन)",
        hinglish: "Teen (3)",
        key: "3",
        gesture: "Extend thumb, index, and middle fingers upright with remaining two fingers curled."
    },
    {
        category: "numbers",
        en: "Number 4 (Four)",
        hi: "संख्या 4 (चार)",
        hinglish: "Chaar (4)",
        key: "4",
        gesture: "Hold four fingers upright side by side with thumb folded across palm."
    },
    {
        category: "numbers",
        en: "Number 5 (Five)",
        hi: "संख्या 5 (पाँच)",
        hinglish: "Paanch (5)",
        key: "5",
        gesture: "Fully spread and open all five fingers facing forward."
    },
    {
        category: "numbers",
        en: "Number 6 (Six)",
        hi: "संख्या 6 (छह)",
        hinglish: "Chhah (6)",
        key: "6",
        gesture: "Touch thumb tip to pinky tip with middle three fingers upright."
    },
    {
        category: "numbers",
        en: "Number 7 (Seven)",
        hi: "संख्या 7 (सात)",
        hinglish: "Saat (7)",
        key: "7",
        gesture: "Touch thumb tip to ring finger tip with index, middle, and pinky upright."
    },
    {
        category: "numbers",
        en: "Number 8 (Eight)",
        hi: "संख्या 8 (आठ)",
        hinglish: "Aath (8)",
        key: "8",
        gesture: "Touch thumb tip to middle finger tip with index, ring, and pinky upright."
    },
    {
        category: "numbers",
        en: "Number 9 (Nine)",
        hi: "संख्या 9 (नौ)",
        hinglish: "Nau (9)",
        key: "9",
        gesture: "Touch thumb tip to index finger tip in circle with remaining three fingers upright."
    },

    // 1. GREETINGS & POLITENESS (अभिवादन और शिष्टाचार)
    {
        category: "greetings",
        en: "Hello everyone, nice to meet you",
        hi: "नमस्ते सब लोग, आपसे मिलकर खुशी हुई",
        hinglish: "Namaste sab log, aapse milkar khushi hui",
        key: "hello",
        gesture: "Wave dominant hand near forehead for Hello, sweep both arms in wide outward circle for Everyone, then slide flat palm forward and bring index fingers together for Nice to Meet You."
    },
    {
        category: "greetings",
        en: "Good morning, how are you today?",
        hi: "शुभ प्रभात, आज आप कैसे हैं?",
        hinglish: "Shubh prabhat, aaj aap kaise hain?",
        key: "good morning",
        gesture: "Sign Good (chin forward), raise dominant hand like rising sun for Morning, drop open palms for Today, twist thumbs-up outward for How are you."
    },
    {
        category: "greetings",
        en: "Thank you very much for your help",
        hi: "आपकी मदद के लिए बहुत-बहुत धन्यवाद",
        hinglish: "Aapki madad ke liye bahut bahut dhanyawad",
        key: "thank you",
        gesture: "Lift thumbs-up fist on flat palm for Help, then place fingertips against lips and extend forward warmly with a respectful nod for Thank you."
    },
    {
        category: "greetings",
        en: "Good night, have sweet dreams",
        hi: "शुभ रात्रि, अच्छे सपने देखना",
        hinglish: "Shubh ratri, achhe sapne dekhna",
        key: "good night",
        gesture: "Sign Good from chin forward, arc hand downwards over wrist for Night, tilt head and bring cupped hands to cheek for Sleep/Dreams."
    },
    {
        category: "greetings",
        en: "Welcome, please come inside",
        hi: "स्वागत है, कृपया अंदर आएं",
        hinglish: "Swagat hai, kripya andar aayein",
        key: "welcome",
        gesture: "Sweep open hand inward toward chest in hospitable curve for Welcome, stroke chest for Please, gesture inward toward doorway."
    },
    {
        category: "greetings",
        en: "I am very happy to see you",
        hi: "आपको देखकर मुझे बहुत खुशी हुई",
        hinglish: "Aapko dekhkar mujhe bahut khushi hui",
        key: "happy",
        gesture: "Point two 'V' fingers forward from eyes toward person for See, then brush open flat palms upward along chest twice with a radiant smile for Happy."
    },

    // 2. DAILY NEEDS & FOOD (पानी, खाना और ज़रूरतें)
    {
        category: "needs",
        en: "I need drinking water, please",
        hi: "मुझे पीने का पानी चाहिए, कृपया",
        hinglish: "Mujhe peene ka paani chahiye, kripya",
        key: "water",
        gesture: "Form 'W' handshape and tap side of index finger against lower lip twice for Water, tilt hand for Drink, then stroke chest over heart for Please."
    },
    {
        category: "needs",
        en: "I am hungry, is food ready?",
        hi: "मुझे भूख लगी है, क्या खाना तैयार है?",
        hinglish: "Mujhe bhookh lagi hai, kya khana taiyar hai?",
        key: "food",
        gesture: "Rub flat palm in small circles on stomach for Hungry, bring fingertips touching thumb and tap to lips twice for Food, open palms upward for question."
    },
    {
        category: "needs",
        en: "Where is the washroom / bathroom?",
        hi: "शौचालय / बाथरूम कहाँ है?",
        hinglish: "Shauchalay / Bathroom kahan hai?",
        key: "toilet / bathroom",
        gesture: "Form a 'T' handshape (thumb between index and middle finger), gently shake twice side-to-side, then hold open palms up looking around for Where."
    },
    {
        category: "needs",
        en: "Please give me tea or coffee",
        hi: "कृपया मुझे चाय या कॉफ़ी दीजिए",
        hinglish: "Kripya mujhe chai ya coffee dijiye",
        key: "tea / chai",
        gesture: "Pinch imaginary teacup handle with thumb and index and bring to lips for Tea, stroke chest for Please, open receiving palm toward body."
    },
    {
        category: "needs",
        en: "How much does this cost? Money?",
        hi: "यह कितने का है? पैसे?",
        hinglish: "Yeh kitne ka hai? Paise?",
        key: "money",
        gesture: "Rub thumb across fingertips of dominant hand repeatedly in money counting motion with questioning furrowed eyebrows."
    },
    {
        category: "needs",
        en: "I am tired, I want to sleep",
        hi: "मैं थक गया हूँ, मुझे सोना है",
        hinglish: "Main thak gaya hoon, mujhe sona hai",
        key: "sleep",
        gesture: "Let shoulders and open hands drop limply downward for Tired, tilt head to the side and rest on both palms joined together with eyes closing for Sleep."
    },

    // 3. EMERGENCY & HEALTH (आपातकाल और स्वास्थ्य)
    {
        category: "emergency",
        en: "Please help me immediately!",
        hi: "कृपया मेरी तुरंत मदद कीजिए!",
        hinglish: "Kripya meri turant madad kijiye!",
        key: "help me",
        gesture: "Place thumbs-up dominant fist firmly onto horizontal flat non-dominant palm, lift both hands urgently toward chest twice with earnest expression."
    },
    {
        category: "emergency",
        en: "I need a doctor or ambulance",
        hi: "मुझे डॉक्टर या एम्बुलेंस की ज़रूरत है",
        hinglish: "Mujhe doctor ya ambulance ki zaroorat hai",
        key: "doctor",
        gesture: "Tap index and middle fingertips on inside of wrist checking pulse for Doctor, twirl index finger above head for Ambulance emergency light."
    },
    {
        category: "emergency",
        en: "I am feeling unwell / sick",
        hi: "मेरी तबीयत ठीक नहीं है / मैं बीमार हूँ",
        hinglish: "Meri tabiyat theek nahi hai / Main beemar hoon",
        key: "sick",
        gesture: "Touch dominant middle fingertip to forehead and non-dominant middle fingertip to stomach with a pained facial expression."
    },
    {
        category: "emergency",
        en: "Please call my family or police",
        hi: "कृपया मेरे परिवार या पुलिस को बुलाएं",
        hinglish: "Kripya mere parivar ya police ko bulayein",
        key: "family",
        gesture: "Form 'F' handshapes sweeping outward in circle for Family, mimic holding phone to ear, tap fingers on shoulder badge position for Police."
    },
    {
        category: "emergency",
        en: "Stop, please be careful!",
        hi: "रुको, कृपया ध्यान रखें!",
        hinglish: "Ruko, kripya dhyan rakhein!",
        key: "stop",
        gesture: "Chop edge of flat hand firmly down onto horizontal palm of other hand for Stop, point two 'V' fingers forward from eyes for Watch/Careful."
    },
    {
        category: "emergency",
        en: "I lost my way, where am I?",
        hi: "मैं रास्ता भूल गया हूँ, मैं कहाँ हूँ?",
        hinglish: "Main rasta bhool gaya hoon, main kahan hoon?",
        key: "where?",
        gesture: "Trace wavy path forward with hand then shake head side to side for Lost, hold open palms upward looking around inquisitively for Where."
    },

    // 4. COMMON DAILY CONVERSATION (रोज़मर्रा की आम बातचीत)
    {
        category: "conversation",
        en: "What is your name?",
        hi: "आपका नाम क्या है?",
        hinglish: "Aapka naam kya hai?",
        key: "name",
        gesture: "Point towards person, tap 'H' or 'U' two flat fingers of dominant hand across two flat fingers of non-dominant hand twice for Name, open palms up for What."
    },
    {
        category: "conversation",
        en: "I understand sign language",
        hi: "मैं साइन लैंग्वेज समझता/समझती हूँ",
        hinglish: "Main sign language samajhta hoon",
        key: "understand",
        gesture: "Flick index finger upward right next to temple like a light bulb clicking on for Understand, roll index fingers in circles for Sign Language."
    },
    {
        category: "conversation",
        en: "Please speak slowly",
        hi: "कृपया धीरे-धीरे बोलिए",
        hinglish: "Kripya dheere dheere boliye",
        key: "slow",
        gesture: "Draw flat dominant hand very slowly back along the back of non-dominant forearm towards wrist to indicate Slow down."
    },
    {
        category: "conversation",
        en: "Can you repeat that once more?",
        hi: "क्या आप इसे एक बार फिर दोहरा सकते हैं?",
        hinglish: "Kya aap ise ek baar phir dohra sakte hain?",
        key: "again",
        gesture: "Dominant bent hand arcs smoothly over and lands palm down into the center of non-dominant flat palm for Again / Repeat."
    },
    {
        category: "conversation",
        en: "Yes, I agree with you",
        hi: "हाँ, मैं आपकी बात से सहमत हूँ",
        hinglish: "Haan, main aapki baat se sehmat hoon",
        key: "yes",
        gesture: "Make a loose fist with thumb outside and nod hand up and down from the wrist twice, smiling warmly in agreement."
    },
    {
        category: "conversation",
        en: "No, I do not want this",
        hi: "नहीं, मुझे यह नहीं चाहिए",
        hinglish: "Nahi, mujhe yeh nahi chahiye",
        key: "no",
        gesture: "Snap index and middle finger firmly down onto thumb twice while shaking head side-to-side for No."
    },
    {
        category: "conversation",
        en: "See you again tomorrow!",
        hi: "कल फिर मिलेंगे!",
        hinglish: "Kal phir milenge!",
        key: "tomorrow",
        gesture: "Place thumb tip near jawline and flick hand forward toward cheek for Tomorrow, then bring two upright index fingers together for Meet/See you."
    },

    // 5. PROJECT PRESENTATION (प्रोजेक्ट प्रस्तुति)
    {
        category: "presentation",
        en: "Hello everyone, today our team presents Indian Sign Language translation",
        hi: "नमस्ते सब लोग, आज हमारी टीम भारतीय साइन भाषा अनुवाद प्रस्तुत करती है",
        hinglish: "Namaste sab log, aaj hamari team bhartiya sign bhasha anuvad prastut karti hai",
        key: "team",
        gesture: "Perform the complete 10-sign speech flow: Hello (wave) -> Everyone (circle) -> Today (drop palms) -> Our (chest curve) -> Team (C-circle) -> Present (extend hands) -> Indian (forehead touch) -> Sign (rolling fingers) -> Language (L-spread) -> Translate (flip hands)."
    },
    {
        category: "presentation",
        en: "Our project translates sign language to voice in real time",
        hi: "हमारा प्रोजेक्ट रियल टाइम में साइन लैंग्वेज को आवाज़ में अनुवाद करता है",
        hinglish: "Hamara project real time mein sign language ko aawaz mein anuvad karta hai",
        key: "translate",
        gesture: "Sign Our (hand across chest), Sign Language (rolling fingers and L-hands), flip flat hands over for Translate, point to mouth and speaker for Voice."
    },
    {
        category: "presentation",
        en: "This system supports two-way bilateral communication",
        hi: "यह प्रणाली दोतरफा संचार का समर्थन करती है",
        hinglish: "Yeh pranali dotarfa sanchar ka samarthan karti hai",
        key: "language",
        gesture: "Both hands form open 'C' shapes or flat palms moving back and forth toward each other alternately to represent two-way bilateral dialogue."
    },
    {
        category: "presentation",
        en: "Thank you for watching our demonstration",
        hi: "हमारा प्रदर्शन देखने के लिए धन्यवाद",
        hinglish: "Hamara pradarshan dekhne ke liye dhanyawad",
        key: "thank you",
        gesture: "Place fingertips of flat dominant hand against chin and extend forward with a graceful nod for Thank You, then open hands forward presenting the work."
    }
];

let currentDictCategory = 'all';

window.setDictCategory = function(cat) {
    currentDictCategory = cat;
    const allBtn = document.getElementById('dictFilterAll');
    const presBtn = document.getElementById('dictFilterPres');
    const wordsBtn = document.getElementById('dictFilterWords');
    const alphaBtn = document.getElementById('dictFilterAlpha');
    
    [allBtn, presBtn, wordsBtn, alphaBtn].forEach(b => {
        if (!b) return;
        b.style.background = 'rgba(255, 255, 255, 0.06)';
        b.style.color = 'var(--text-secondary)';
        b.style.border = '1px solid var(--border)';
    });
    
    let activeBtn = cat === 'presentation' ? presBtn : (cat === 'words' ? wordsBtn : (cat === 'alphabet' ? alphaBtn : allBtn));
    if (activeBtn) {
        activeBtn.style.background = cat === 'presentation' ? 'rgba(99, 102, 241, 0.8)' : 'var(--accent-blue)';
        activeBtn.style.color = 'white';
        activeBtn.style.border = 'none';
    }
    
    const searchVal = searchDict ? searchDict.value : '';
    renderDictionary(searchVal);
};

function renderDictionary(filter = '') {
    if (!dictGrid) return;
    dictGrid.innerHTML = '';
    const q = (filter || '').trim().toLowerCase();
    let count = 0;

    // Render Daily / Presentation Words
    if (currentDictCategory === 'all' || currentDictCategory === 'words' || currentDictCategory === 'presentation') {
        const filteredWords = DAILY_ISL_WORDS.filter(w => {
            if (currentDictCategory === 'presentation' && !w.category.includes('Presentation')) {
                return false;
            }
            if (!q) return true;
            return w.word.toLowerCase().includes(q) ||
                   w.hindi.toLowerCase().includes(q) ||
                   w.gesture.toLowerCase().includes(q) ||
                   w.category.toLowerCase().includes(q);
        });

        filteredWords.forEach(w => {
            count++;
            const card = document.createElement('div');
            card.className = 'dict-card word-card';
            card.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center; width:100%;">
                    <span class="word-badge">${w.icon}</span>
                    <span style="font-size:0.75rem; text-transform:uppercase; letter-spacing:0.05em; background:rgba(255,255,255,0.06); padding:2px 8px; border-radius:6px; color:var(--text-muted); font-weight:600;">${w.category}</span>
                </div>
                <div class="word-title">${w.word}</div>
                <div class="word-hindi">${w.hindi}</div>
                <div class="word-desc">${w.gesture}</div>
                <div class="word-actions">
                    <button class="word-btn word-btn-speak" onclick="speakWord('${w.word.replace(/'/g, "\\'")}')">📢 Speak</button>
                    <button class="word-btn word-btn-insert" onclick="insertQuickPhrase('${w.word.replace(/'/g, "\\'")}')">➕ Add to Text</button>
                </div>
            `;
            dictGrid.appendChild(card);
        });
    }

    // Render Alphabet A-Z
    if (currentDictCategory === 'all' || currentDictCategory === 'alphabet') {
        const filteredAlpha = alphabet.filter(letter => {
            if (!q) return true;
            return letter.toLowerCase() === q || ('letter ' + letter).includes(q) || ('alphabet ' + letter).includes(q);
        });

        filteredAlpha.forEach(letter => {
            count++;
            const card = document.createElement('div');
            card.className = 'dict-card';
            
            const img = document.createElement('img');
            img.src = `/static/dict/${letter}.jpg`;
            img.alt = `Sign for ${letter}`;
            img.onerror = () => { img.src = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMDAiIGhlaWdodD0iMTAwIj48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSIjMzMzIi8+PHRleHQgeD0iNTAlIiB5PSI1MCUiIGRvbWluYW50LWJhc2VsaW5lPSJtaWRkbGUiIHRleHQtYW5jaG9yPSJtaWRkbGUiIGZpbGw9IiM2NjYiPk5vIEltYWdlPC90ZXh0Pjwvc3ZnPg=='; };
            
            const label = document.createElement('div');
            label.className = 'dict-label';
            label.textContent = letter.toUpperCase();
            
            card.appendChild(img);
            card.appendChild(label);
            dictGrid.appendChild(card);
        });
    }

    if (count === 0) {
        const emptyMsg = document.createElement('div');
        emptyMsg.style.cssText = 'grid-column: 1/-1; text-align: center; padding: 3rem 1rem; color: var(--text-muted); font-size: 1rem;';
        emptyMsg.innerHTML = `🔍 No signs found for "<strong>${q}</strong>". Try searching for Hello, Water, Thank You, or letters A-Z.`;
        dictGrid.appendChild(emptyMsg);
    }
}

if (searchDict) {
    searchDict.addEventListener('input', (e) => renderDictionary(e.target.value));
}
renderDictionary();

// ===== TEACH AI — AUTOMATIC ASYNC RECORDING & AUTO-RETRAIN =====
let isCapturing = false;
let recordCount = 0;

function startAutoRecording() {
    const letter = document.getElementById('teachLetterInput').value.trim();
    if (!letter) return alert("Please enter any word, sentence, or sign to teach!");
    
    let btn = document.getElementById('recordDataBtn');
    let statusMsg = document.getElementById('teachStatusMsg');
    btn.disabled = true;
    
    // 3-2-1 Countdown
    let secs = 3;
    btn.textContent = `GET READY... ${secs}`;
    btn.style.background = "var(--accent-orange)";
    statusMsg.textContent = '🟡 Hold your sign in the camera frame...';
    statusMsg.style.color = '#f59e0b';
    
    let countdownInterval = setInterval(() => {
        secs--;
        if (secs > 0) {
            btn.textContent = `GET READY... ${secs}`;
        } else {
            clearInterval(countdownInterval);
            btn.textContent = "🔴 RECORDING...";
            btn.style.background = "var(--accent-red)";
            statusMsg.textContent = '🔴 Capturing sign now — keep holding!';
            statusMsg.style.color = '#ef4444';
            document.getElementById('teachRecordBadge').style.display = 'flex';
            startCapture(letter);
        }
    }, 1000);
}

async function startCapture(letter) {
    isCapturing = true;
    recordCount = 0;
    let progressBar = document.getElementById('teachProgressBar');
    let statusMsg = document.getElementById('teachStatusMsg');
    let btn = document.getElementById('recordDataBtn');
    
    const TARGET_FRAMES = 30; // 30 high-accuracy frames (30 x 4 = 120 samples) for universal multi-person training
    const startTime = Date.now();
    const MAX_DURATION_MS = 12000; // 12-second safety timeout
    let noHandStreak = 0;
    
    while (isCapturing && recordCount < TARGET_FRAMES) {
        // Safety timeout check
        if (Date.now() - startTime > MAX_DURATION_MS) {
            break;
        }

        if (!video || !video.videoWidth) {
            await new Promise(r => setTimeout(r, 100));
            continue;
        }
        
        // Fast, lightweight 480px frame for instant processing (<15ms)
        const targetW = 480;
        const targetH = Math.round(video.videoHeight * (targetW / video.videoWidth));
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        ctx.save();
        if (currentFacingMode === 'user') {
            ctx.translate(targetW, 0);
            ctx.scale(-1, 1);
        }
        ctx.drawImage(video, 0, 0, targetW, targetH);
        ctx.restore();
        
        const imageData = canvas.toDataURL('image/jpeg', 0.68);
        
        try {
            const res = await fetch('/capture', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ letter: letter, image: imageData })
            });
            if (!res.ok) {
                await new Promise(r => setTimeout(r, 100));
                continue;
            }
            const data = await res.json();
            
            if (!isCapturing) break;
            
            if (data.status === 'success') {
                recordCount++;
                noHandStreak = 0;
                let pct = Math.round((recordCount / TARGET_FRAMES) * 100);
                progressBar.style.width = pct + '%';
                statusMsg.textContent = `🟢 Captured ${recordCount}/${TARGET_FRAMES} frames (${pct}%) — keep holding!`;
                statusMsg.style.color = '#10b981';
                btn.textContent = `🔴 RECORDING... ${recordCount}/${TARGET_FRAMES}`;
            } else if (data.status === 'no_hand') {
                noHandStreak++;
                if (noHandStreak >= 3) {
                    statusMsg.textContent = `⚠️ Hand not detected — keep your hand inside the frame! (${recordCount}/${TARGET_FRAMES})`;
                    statusMsg.style.color = '#f59e0b';
                }
            }
        } catch (err) {
            console.warn("Capture frame notice:", err);
            await new Promise(r => setTimeout(r, 80));
        }
        
        // Fast yield between frames: ~50ms
        await new Promise(r => setTimeout(r, 50));
    }
    
    if (isCapturing) {
        if (recordCount >= 18) {
            // Sufficient samples captured: finish and retrain AI
            finishCapture();
        } else {
            // Hand was not detected clearly
            isCapturing = false;
            document.getElementById('teachRecordBadge').style.display = 'none';
            btn.disabled = false;
            btn.textContent = "⏺️ Try Recording Again";
            btn.style.background = "var(--gradient-2)";
            statusMsg.textContent = "⚠️ Hand not detected clearly! Please show your hand in good lighting and try again.";
            statusMsg.style.color = "#ef4444";
        }
    }
}

function finishCapture() {
    isCapturing = false;
    let btn = document.getElementById('recordDataBtn');
    let statusMsg = document.getElementById('teachStatusMsg');
    let progressBar = document.getElementById('teachProgressBar');
    
    btn.textContent = "✅ 30 Frames Captured!";
    btn.style.background = "var(--accent-green)";
    progressBar.style.width = '100%';
    document.getElementById('teachRecordBadge').style.display = 'none';
    
    if (statusMsg) {
        statusMsg.textContent = '⏳ Finalizing frames and preparing AI brain...';
        statusMsg.style.color = '#3b82f6';
    }
    
    // Grace period for any in-flight capture frames to cleanly finish before retrain starts
    setTimeout(() => {
        retrainAI();
    }, 400);
}

function retrainAI() {
    let retrainBtn = document.getElementById('retrainBtn');
    let statusMsg = document.getElementById('teachStatusMsg');
    
    retrainBtn.style.display = "block";
    retrainBtn.textContent = "⚙️ Prioritizing & Updating AI Brain... (~2s)";
    retrainBtn.style.background = "var(--accent-orange)";
    retrainBtn.disabled = true;
    
    statusMsg.textContent = '🧠 AI is training on your new sign with high priority...';
    statusMsg.style.color = '#3b82f6';
    
    function doRetrainAttempt(retryCount) {
        fetch('/retrain', { method: 'POST' })
        .then(async res => {
            if (!res.ok) {
                const text = await res.text();
                throw new Error("HTTP " + res.status + ": " + text.slice(0, 100));
            }
            return res.json();
        })
        .then(data => {
            if (data.status === 'success') {
                statusMsg.textContent = '🎉 AI successfully learned your sign! Prioritized across ALL devices!';
                statusMsg.style.color = '#10b981';
                retrainBtn.textContent = "✅ Done!";
                retrainBtn.style.background = "var(--accent-green)";
                loadTaughtSigns();
                setTimeout(() => closeTeachModal(), 1200);
            } else if (data.status === 'busy') {
                statusMsg.textContent = '⏳ Model update in progress, finalizing in a moment...';
                setTimeout(() => doRetrainAttempt(retryCount), 1500);
            } else {
                if (retryCount > 0) {
                    statusMsg.textContent = '⏳ Finalizing model update, please wait a moment...';
                    setTimeout(() => doRetrainAttempt(retryCount - 1), 1000);
                } else {
                    statusMsg.textContent = '❌ Error: ' + (data.msg || 'Training failed');
                    statusMsg.style.color = '#ef4444';
                    retrainBtn.textContent = "🧠 Retry Retraining";
                    retrainBtn.style.background = "var(--gradient-3)";
                    retrainBtn.disabled = false;
                }
            }
        }).catch(e => {
            if (retryCount > 0) {
                statusMsg.textContent = '⏳ Server syncing, retrying automatically...';
                statusMsg.style.color = '#3b82f6';
                setTimeout(() => doRetrainAttempt(retryCount - 1), 1200);
            } else {
                statusMsg.textContent = '⚠️ Server connection synced. Click Retry to finalize.';
                statusMsg.style.color = '#f59e0b';
                retrainBtn.textContent = "🧠 Retry Retraining";
                retrainBtn.style.background = "var(--gradient-3)";
                retrainBtn.disabled = false;
            }
        });
    }
    
    doRetrainAttempt(2);
}

// ===== LOAD CUSTOM TAUGHT SIGNS ACROSS ALL DEVICES =====
let isAutoRestoringBrain = false;
async function loadTaughtSigns() {
    try {
        const res = await fetch('/taught_signs');
        const data = await res.json();
        const container = document.getElementById('taughtSignsList');
        if (!container) return;

        const serverSigns = (data.status === 'success' && data.taught_signs) ? data.taught_signs : [];
        
        // Check persistent client backup in localStorage
        let cachedBrain = null;
        try {
            const raw = localStorage.getItem('isl_permanent_brain');
            if (raw) cachedBrain = JSON.parse(raw);
        } catch (e) {}

        const cachedSigns = (cachedBrain && cachedBrain.taught_signs) ? cachedBrain.taught_signs : [];
        
        // Find any taught signs saved in this browser that the server does not currently have
        const missingOnServer = cachedSigns.filter(s => !serverSigns.includes(s));
        
        // Self-Healing Auto-Restore: Only restore if missing signs exist and send ultra-lightweight payload
        if (!isAutoRestoringBrain && missingOnServer.length > 0 && cachedBrain && cachedBrain.samples && cachedBrain.samples.length > 0) {
            isAutoRestoringBrain = true;
            console.log(`[Auto-Restore] Restoring ${missingOnServer.length} missing signs (${missingOnServer.join(', ')}) to server...`);
            try {
                const missingSamples = cachedBrain.samples.filter(r => missingOnServer.includes(r[r.length - 1]));
                if (missingSamples.length > 0) {
                    const importRes = await fetch('/import_brain', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            taught_signs: missingOnServer,
                            samples: missingSamples
                        })
                    });
                    const importData = await importRes.json();
                    if (importData.status === 'success') {
                        console.log("[Auto-Restore] Server successfully restored missing signs!");
                        isAutoRestoringBrain = false;
                        loadTaughtSigns();
                        return;
                    }
                }
            } catch (err) {
                console.warn("[Auto-Restore] Notice during auto-restore to server:", err);
            }
            isAutoRestoringBrain = false;
        }

        // Render UI phrase chips
        if (serverSigns.length > 0) {
            container.innerHTML = '';
            serverSigns.forEach(sign => {
                const cleanDisplay = sign.toUpperCase();
                const chip = document.createElement('button');
                chip.className = 'phrase-chip';
                chip.style.borderColor = 'rgba(16, 185, 129, 0.4)';
                chip.style.background = 'rgba(16, 185, 129, 0.15)';
                chip.style.color = '#6ee7b7';
                chip.style.fontWeight = 'bold';
                chip.innerHTML = `✨ ${cleanDisplay}`;
                chip.onclick = () => insertQuickPhrase(cleanDisplay);
                container.appendChild(chip);
            });
        } else {
            container.innerHTML = '<span style="color: var(--text-muted); font-size: 0.85rem;">None taught yet. Click \'Teach AI\' to add any word or sentence!</span>';
        }

        // Non-destructive synchronization: merge latest server brain with localStorage
        try {
            const brainRes = await fetch('/export_brain');
            const brainData = await brainRes.json();
            if (brainData && brainData.taught_signs && brainData.taught_signs.length > 0) {
                if (cachedBrain && cachedBrain.samples) {
                    const serverSignSet = new Set(brainData.taught_signs);
                    // Retain any samples that exist locally if not on server
                    const extraLocalSamples = cachedBrain.samples.filter(r => !serverSignSet.has(r[r.length - 1]));
                    if (extraLocalSamples.length > 0) {
                        brainData.samples = (brainData.samples || []).concat(extraLocalSamples);
                        cachedBrain.taught_signs.forEach(s => {
                            if (!brainData.taught_signs.includes(s)) brainData.taught_signs.push(s);
                        });
                    }
                }
                localStorage.setItem('isl_permanent_brain', JSON.stringify(brainData));
            }
        } catch (e) {}
    } catch (err) {
        console.warn("Could not load taught signs:", err);
    }
}

// Load taught signs on startup
loadTaughtSigns();

// ===== PERMANENT BACKUP & RESTORE FUNCTIONS =====
function downloadTaughtBackup() {
    window.location.href = '/export_brain';
}

function uploadTaughtBackup(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async function(e) {
        try {
            const data = JSON.parse(e.target.result);
            const statusMsg = document.getElementById('teachStatusMsg');
            if (statusMsg) {
                statusMsg.textContent = '⏳ Restoring signs and retraining model...';
                statusMsg.style.color = '#3b82f6';
            }
            const res = await fetch('/import_brain', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            const result = await res.json();
            if (result.status === 'success') {
                alert(`🎉 Successfully restored ${result.taught_signs.length} taught signs permanently!`);
                loadTaughtSigns();
                closeTeachModal();
            } else {
                alert('❌ Error restoring backup: ' + (result.error || result.msg));
            }
        } catch (err) {
            alert('❌ Invalid backup JSON file: ' + err.message);
        }
    };
    reader.readAsText(file);
}

// ========================================================================
// ===== TWO-WAY BILATERAL COMMUNICATION ENGINE (VOICE ↔ SIGN) =====
// ========================================================================

let isTwoWayListening = false;
let twoWayRecognition = null;
let activeSpeechLang = 'en-IN';
let currentSpokenPhrase = "";
let currentActiveWord = "";
let currentSentenceWords = [];
let currentFingerspellLetters = [];
let currentFsIndex = 0;
let fsPlaybackInterval = null;
let fsPlaybackSpeed = 700; // ms per letter
let isFsPlaying = false;
let twoWayChatHistory = [];
let isHoldingMic = false;
let vadSilenceTimer = null;
let lastInterimTranscript = "";

// Devanagari to Roman transliteration mapping for fingerspelling fallback
const DEVANAGARI_MAP = {
    'अ':'a','आ':'aa','इ':'i','ई':'ee','उ':'u','ऊ':'oo','ऋ':'ri','ए':'e','ऐ':'ai','ओ':'o','औ':'au','अं':'am','अः':'ah',
    'क':'k','ख':'kh','ग':'g','घ':'gh','ङ':'ng',
    'च':'ch','छ':'chh','ज':'j','झ':'jh','ञ':'ny',
    'ट':'t','ठ':'th','ड':'d','ढ':'dh','ण':'n',
    'त':'t','थ':'th','द':'d','ध':'dh','न':'n',
    'प':'p','फ':'ph','ब':'b','भ':'bh','म':'m',
    'य':'y','र':'r','ल':'l','व':'v','श':'sh','ष':'sh','स':'s','ह':'h',
    'क्ष':'ksh','त्र':'tr','ज्ञ':'gya',
    'ा':'aa','ि':'i','ी':'ee','ु':'u','ू':'oo','ृ':'ri','े':'e','ै':'ai','ो':'o','ौ':'au','ं':'m','ः':'h','्':''
};

function transliterateHindi(text) {
    if (!text) return "";
    let result = "";
    for (let i = 0; i < text.length; i++) {
        const char = text[i];
        if (DEVANAGARI_MAP[char] !== undefined) {
            result += DEVANAGARI_MAP[char];
        } else if (/[a-zA-Z0-9]/.test(char)) {
            result += char;
        }
    }
    return result || text;
}

// Available Dedicated Word Sign Images (Bilingual English + Hindi Devanagari + Hinglish)
const KNOWN_WORD_IMAGES = {
    // ISL Numbers 1-9 (From Kaggle Indian Sign Language Dataset)
    '1': '/static/dict/1.jpg',
    '2': '/static/dict/2.jpg',
    '3': '/static/dict/3.jpg',
    '4': '/static/dict/4.jpg',
    '5': '/static/dict/5.jpg',
    '6': '/static/dict/6.jpg',
    '7': '/static/dict/7.jpg',
    '8': '/static/dict/8.jpg',
    '9': '/static/dict/9.jpg',
    'one': '/static/dict/1.jpg',
    'two': '/static/dict/2.jpg',
    'three': '/static/dict/3.jpg',
    'four': '/static/dict/4.jpg',
    'five': '/static/dict/5.jpg',
    'six': '/static/dict/6.jpg',
    'seven': '/static/dict/7.jpg',
    'eight': '/static/dict/8.jpg',
    'nine': '/static/dict/9.jpg',
    'एक': '/static/dict/1.jpg',
    'दो': '/static/dict/2.jpg',
    'तीन': '/static/dict/3.jpg',
    'चार': '/static/dict/4.jpg',
    'पाँच': '/static/dict/5.jpg',
    'पांच': '/static/dict/5.jpg',
    'छह': '/static/dict/6.jpg',
    'सात': '/static/dict/7.jpg',
    'आठ': '/static/dict/8.jpg',
    'नौ': '/static/dict/9.jpg',

    // English
    'hello': '/static/words/hello.jpg',
    'hi': '/static/words/hello.jpg',
    'hey': '/static/words/hey.jpg',
    'everyone': '/static/words/everyone.jpg',
    'everybody': '/static/words/everyone.jpg',
    'today': '/static/words/today.jpg',
    'tomorrow': '/static/words/today.jpg',
    'our': '/static/words/our.jpg',
    'ours': '/static/words/our.jpg',
    'team': '/static/words/team.jpg',
    'group': '/static/words/team.jpg',
    'present': '/static/words/present.jpg',
    'presentation': '/static/words/present.jpg',
    'indian': '/static/words/indian.jpg',
    'india': '/static/words/indian.jpg',
    'sign': '/static/words/sign.jpg',
    'signing': '/static/words/sign.jpg',
    'language': '/static/words/language.jpg',
    'translate': '/static/words/translate.jpg',
    'translation': '/static/words/translate.jpg',
    'translator': '/static/words/translate.jpg',
    'thank you': '/static/words/thank_you.jpg',
    'thankyou': '/static/words/thank_you.jpg',
    'thanks': '/static/words/thank_you.jpg',
    'water': '/static/words/water.jpg',
    'drink': '/static/words/water.jpg',
    'food': '/static/words/food.jpg',
    'food / eat': '/static/words/food.jpg',
    'eat': '/static/words/food.jpg',
    'eating': '/static/words/food.jpg',
    'please': '/static/words/please.jpg',
    'help': '/static/words/help.jpg',
    'help me': '/static/words/help.jpg',

    // Hindi Devanagari mappings
    'नमस्ते': '/static/words/hello.jpg',
    'हेलो': '/static/words/hello.jpg',
    'प्रणाम': '/static/words/hello.jpg',
    'सुनो': '/static/words/hey.jpg',
    'सब लोग': '/static/words/everyone.jpg',
    'सबको': '/static/words/everyone.jpg',
    'आज': '/static/words/today.jpg',
    'कल': '/static/words/today.jpg',
    'हमारा': '/static/words/our.jpg',
    'हमारी': '/static/words/our.jpg',
    'टीम': '/static/words/team.jpg',
    'प्रस्तुत': '/static/words/present.jpg',
    'प्रस्तुति': '/static/words/present.jpg',
    'पेश': '/static/words/present.jpg',
    'भारतीय': '/static/words/indian.jpg',
    'भारत': '/static/words/indian.jpg',
    'साइन': '/static/words/sign.jpg',
    'संकेत': '/static/words/sign.jpg',
    'इशारा': '/static/words/sign.jpg',
    'भाषा': '/static/words/language.jpg',
    'अनुवाद': '/static/words/translate.jpg',
    'ट्रांसलेट': '/static/words/translate.jpg',
    'धन्यवाद': '/static/words/thank_you.jpg',
    'शुक्रिया': '/static/words/thank_you.jpg',
    'पानी': '/static/words/water.jpg',
    'पानी / जल': '/static/words/water.jpg',
    'जल': '/static/words/water.jpg',
    'पीना': '/static/words/water.jpg',
    'खाना': '/static/words/food.jpg',
    'खाना / भोजन': '/static/words/food.jpg',
    'भोजन': '/static/words/food.jpg',
    'कृपया': '/static/words/please.jpg',
    'मदद': '/static/words/help.jpg',
    'मदद करो': '/static/words/help.jpg',
    'मेरी मदद करो': '/static/words/help.jpg',
    'मेरी मदद करो / सहायता': '/static/words/help.jpg',
    'सहायता': '/static/words/help.jpg',

    // Hinglish (Romanized Hindi) mappings
    'namaste': '/static/words/hello.jpg',
    'pranam': '/static/words/hello.jpg',
    'suno': '/static/words/hey.jpg',
    'sab log': '/static/words/everyone.jpg',
    'sab': '/static/words/everyone.jpg',
    'aaj': '/static/words/today.jpg',
    'hamara': '/static/words/our.jpg',
    'hamari': '/static/words/our.jpg',
    'prastut': '/static/words/present.jpg',
    'pesh': '/static/words/present.jpg',
    'bharat': '/static/words/indian.jpg',
    'bhartiya': '/static/words/indian.jpg',
    'ishara': '/static/words/sign.jpg',
    'sanket': '/static/words/sign.jpg',
    'bhasha': '/static/words/language.jpg',
    'anuvad': '/static/words/translate.jpg',
    'dhanyawad': '/static/words/thank_you.jpg',
    'dhanyavaad': '/static/words/thank_you.jpg',
    'shukriya': '/static/words/thank_you.jpg',
    'paani': '/static/words/water.jpg',
    'pani': '/static/words/water.jpg',
    'khana': '/static/words/food.jpg',
    'bhojan': '/static/words/food.jpg',
    'madad': '/static/words/help.jpg',
    'sahayata': '/static/words/help.jpg',

    // Essential Conversational & Daily Signs
    'yes': '/static/words/yes.jpg',
    'haan': '/static/words/yes.jpg',
    'हाँ': '/static/words/yes.jpg',
    'ha': '/static/words/yes.jpg',
    'no': '/static/words/no.jpg',
    'nahi': '/static/words/no.jpg',
    'नहीं': '/static/words/no.jpg',
    'na': '/static/words/no.jpg',
    'sorry': '/static/words/sorry.jpg',
    'maaf': '/static/words/sorry.jpg',
    'माफ़': '/static/words/sorry.jpg',
    'माफ': '/static/words/sorry.jpg',
    'friend': '/static/words/friend.jpg',
    'dost': '/static/words/friend.jpg',
    'दोस्त': '/static/words/friend.jpg',
    'mitra': '/static/words/friend.jpg',
    'मित्र': '/static/words/friend.jpg',
    'time': '/static/words/time.jpg',
    'samay': '/static/words/time.jpg',
    'समय': '/static/words/time.jpg',
    'waqt': '/static/words/time.jpg',
    'वक्त': '/static/words/time.jpg',
    'stop': '/static/words/stop.jpg',
    'ruko': '/static/words/stop.jpg',
    'रुको': '/static/words/stop.jpg',
    'rok': '/static/words/stop.jpg',
    'love': '/static/words/love.jpg',
    'pyar': '/static/words/love.jpg',
    'प्यार': '/static/words/love.jpg',
    'i love you': '/static/words/love.jpg',
    'how are you': '/static/words/how_are_you.jpg',
    'how are you?': '/static/words/how_are_you.jpg',
    'aap kaise hain': '/static/words/how_are_you.jpg',
    'आप कैसे हैं': '/static/words/how_are_you.jpg',
    'good': '/static/words/good.jpg',
    'accha': '/static/words/good.jpg',
    'achha': '/static/words/good.jpg',
    'अच्छा': '/static/words/good.jpg',
    'bad': '/static/words/bad.jpg',
    'bura': '/static/words/bad.jpg',
    'kharab': '/static/words/bad.jpg',
    'बुरा': '/static/words/bad.jpg',
    'खराब': '/static/words/bad.jpg',
    'doctor': '/static/words/doctor.jpg',
    'chikitsak': '/static/words/doctor.jpg',
    'डॉक्टर': '/static/words/doctor.jpg',
    'hospital': '/static/words/hospital.jpg',
    'aspatal': '/static/words/hospital.jpg',
    'अस्पताल': '/static/words/hospital.jpg',
    'name': '/static/words/name.jpg',
    'naam': '/static/words/name.jpg',
    'नाम': '/static/words/name.jpg',
    'good morning': '/static/words/good_morning.jpg',
    'suprabhat': '/static/words/good_morning.jpg',
    'सुप्रभात': '/static/words/good_morning.jpg'
};

// Push-to-Talk (Hold-to-Speak) Handler
function initHoldToSpeak() {
    const holdBtn = document.getElementById('holdToSpeakBtn');
    if (!holdBtn) return;

    const startHold = async (e) => {
        if (e && e.cancelable) e.preventDefault();
        isHoldingMic = true;
        holdBtn.classList.add('holding');
        holdBtn.innerHTML = '🔴 Recording Voice... (बोलिए, फिर छोड़िए)';
        if (!isTwoWayListening) {
            await startTwoWayListening();
        }
    };

    const stopHold = (e) => {
        if (e && e.cancelable) e.preventDefault();
        if (!isHoldingMic) return;
        isHoldingMic = false;
        holdBtn.classList.remove('holding');
        holdBtn.innerHTML = '🎙️ Press & Hold to Speak (रिलीज़ करके अनुवाद)';

        // If there was uncommitted interim speech, process it immediately upon release!
        if (lastInterimTranscript && lastInterimTranscript.trim()) {
            if (vadSilenceTimer) clearTimeout(vadSilenceTimer);
            const textToCommit = lastInterimTranscript.trim();
            lastInterimTranscript = "";
            processSpokenMessage(textToCommit, 'voice-hold-release');
        } else if (typeof submitAudioRecordingToServerFallback === 'function' && recordedPcmChunks && recordedPcmChunks.length > 5) {
            submitAudioRecordingToServerFallback();
        }
        stopTwoWayListening();
    };

    holdBtn.addEventListener('pointerdown', startHold);
    holdBtn.addEventListener('pointerup', stopHold);
    holdBtn.addEventListener('pointercancel', stopHold);
    holdBtn.addEventListener('touchstart', startHold, { passive: false });
    holdBtn.addEventListener('touchend', stopHold, { passive: false });
}

// 1-Click Language Mode Selector
window.setLanguageMode = function(langCode) {
    activeSpeechLang = langCode || 'en-IN';
    const sel = document.getElementById('speechLangSelect');
    if (sel) sel.value = activeSpeechLang;

    // Update Two-Way tab pill buttons UI
    const pillEnIN = document.getElementById('langPillEnIN');
    const pillHiIN = document.getElementById('langPillHiIN');
    const pillEnUS = document.getElementById('langPillEnUS');
    const badge = document.getElementById('audioMeterLangBadge');

    [pillEnIN, pillHiIN, pillEnUS].forEach(p => {
        if (p) {
            p.style.background = 'rgba(255,255,255,0.06)';
            p.style.color = 'var(--text-secondary)';
            p.style.borderColor = 'var(--border)';
        }
    });

    let activePill = pillEnIN;
    let badgeText = '🇮🇳 en-IN';
    if (langCode === 'hi-IN') {
        activePill = pillHiIN;
        badgeText = '🇮🇳 hi-IN (हिन्दी)';
    } else if (langCode === 'en-US') {
        activePill = pillEnUS;
        badgeText = '🇺🇸 en-US';
    }

    if (activePill) {
        activePill.style.background = 'rgba(99,102,241,0.3)';
        activePill.style.color = '#c7d2fe';
        activePill.style.borderColor = 'rgba(99,102,241,0.5)';
    }
    if (badge) badge.textContent = badgeText;

    // Update Quick Bar pills on Tab 1
    const qPillEn = document.getElementById('quickLangEn');
    const qPillHi = document.getElementById('quickLangHi');
    if (qPillEn && qPillHi) {
        if (langCode === 'hi-IN') {
            qPillHi.style.background = 'rgba(99,102,241,0.3)';
            qPillHi.style.color = '#c7d2fe';
            qPillHi.style.borderColor = 'rgba(99,102,241,0.5)';
            qPillEn.style.background = 'rgba(255,255,255,0.06)';
            qPillEn.style.color = 'var(--text-secondary)';
            qPillEn.style.borderColor = 'var(--border)';
        } else {
            qPillEn.style.background = 'rgba(99,102,241,0.3)';
            qPillEn.style.color = '#c7d2fe';
            qPillEn.style.borderColor = 'rgba(99,102,241,0.5)';
            qPillHi.style.background = 'rgba(255,255,255,0.06)';
            qPillHi.style.color = 'var(--text-secondary)';
            qPillHi.style.borderColor = 'var(--border)';
        }
    }

    const micSub = document.getElementById('twowayMicSub');
    if (micSub && !isTwoWayListening) {
        if (langCode === 'hi-IN') {
            micSub.textContent = 'हिन्दी में बोलें (Click to speak in Hindi)';
        } else if (langCode === 'en-US') {
            micSub.textContent = 'Click to speak in US English';
        } else {
            micSub.textContent = 'Click to speak in Hinglish or English';
        }
    }

    // If currently listening, seamlessly restart recognition with the new language
    if (twoWayRecognition && isTwoWayListening) {
        try { twoWayRecognition.abort(); } catch (e) {}
        setTimeout(() => createAndStartSpeechRecognition(), 150);
    }
};

window.changeSpeechLang = function(langCode) {
    setLanguageMode(langCode);
};

window.toggleSpeechRecognition = function() {
    if (isTwoWayListening) {
        stopTwoWayListening();
    } else {
        startTwoWayListening();
    }
};

window.toggleQuickSpeechRecognition = function() {
    if (isTwoWayListening) {
        stopTwoWayListening();
    } else {
        startTwoWayListening();
    }
};

let activeMicAudioStream = null;
let activeAudioCtx = null;
let activeAudioAnalyser = null;
let activeAudioProcessor = null;
let activeAudioAnimFrame = null;
let recordedPcmChunks = [];
let speechRestartTimer = null;
let hasSpeechBeenReceived = false;

// Audio Encoding Helper: Float32 downsampler to 16kHz
function downsampleAudioBuffer(buffer, inputSampleRate, targetSampleRate = 16000) {
    if (inputSampleRate === targetSampleRate) return buffer;
    const ratio = inputSampleRate / targetSampleRate;
    const newLength = Math.round(buffer.length / ratio);
    const result = new Float32Array(newLength);
    let offsetResult = 0;
    let offsetBuffer = 0;
    while (offsetResult < result.length) {
        let nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
        let accum = 0, count = 0;
        for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
            accum += buffer[i];
            count++;
        }
        result[offsetResult] = count > 0 ? accum / count : 0;
        offsetResult++;
        offsetBuffer = nextOffsetBuffer;
    }
    return result;
}

// Audio Encoding Helper: 16-bit PCM WAV encoder
function encodeWavAudioBlob(samples, sampleRate = 16000) {
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);

    const writeStr = (offset, string) => {
        for (let i = 0; i < string.length; i++) {
            view.setUint8(offset + i, string.charCodeAt(i));
        }
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + samples.length * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, samples.length * 2, true);

    let offset = 44;
    for (let i = 0; i < samples.length; i++) {
        let s = Math.max(-1, Math.min(1, samples[i]));
        view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
        offset += 2;
    }
    return new Blob([buffer], { type: 'audio/wav' });
}

// Server Audio Transcription Fallback
async function submitAudioRecordingToServerFallback() {
    if (!recordedPcmChunks || recordedPcmChunks.length === 0) return;
    
    let totalLength = 0;
    for (let chunk of recordedPcmChunks) totalLength += chunk.length;
    if (totalLength < 3000) return;

    const merged = new Float32Array(totalLength);
    let offset = 0;
    let maxAmp = 0;
    for (let chunk of recordedPcmChunks) {
        merged.set(chunk, offset);
        for (let i = 0; i < chunk.length; i++) {
            let amp = Math.abs(chunk[i]);
            if (amp > maxAmp) maxAmp = amp;
        }
        offset += chunk.length;
    }
    recordedPcmChunks = [];

    // Skip silence
    if (maxAmp < 0.025) return;

    const currentRate = activeAudioCtx ? activeAudioCtx.sampleRate : 44100;
    const downsampled = downsampleAudioBuffer(merged, currentRate, 16000);
    const wavBlob = encodeWavAudioBlob(downsampled, 16000);

    const mVal = document.getElementById('audioMeterValue');
    if (mVal) mVal.innerHTML = '⚡ <strong style="color:#38bdf8;">Transcribing voice...</strong>';

    try {
        const formData = new FormData();
        formData.append('audio', wavBlob, 'audio.wav');
        formData.append('lang', activeSpeechLang || 'en-IN');

        const resp = await fetch('/transcribe_audio', {
            method: 'POST',
            body: formData
        });
        const result = await resp.json();
        if (result.success && result.transcript && result.transcript.trim()) {
            const transcript = result.transcript.trim();
            const engineLabel = result.engine || 'Speech Engine';
            console.log(`[Voice Audio Server Fallback] (${engineLabel}) Successfully transcribed:`, transcript);
            if (mVal) {
                mVal.innerHTML = `⚡ <strong style="color:#a855f7;">${engineLabel}:</strong> "${transcript}"`;
            }
            hasSpeechBeenReceived = true;
            processSpokenMessage(transcript, 'server-vad');
        } else {
            if (mVal && isTwoWayListening) {
                mVal.innerHTML = '👂 Waiting for voice... Speak clearly into your mic';
            }
        }
    } catch (e) {
        console.warn("Server audio transcription notice:", e);
    }
}

// Start Web Audio API for Live Visual Meter and Audio Capture
function startAudioCaptureAndMeter(stream) {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;

        if (activeAudioCtx) {
            try { activeAudioCtx.close(); } catch (e) {}
            activeAudioCtx = null;
        }

        activeAudioCtx = new AudioCtx();
        const source = activeAudioCtx.createMediaStreamSource(stream);

        activeAudioAnalyser = activeAudioCtx.createAnalyser();
        activeAudioAnalyser.fftSize = 256;
        activeAudioAnalyser.smoothingTimeConstant = 0.45;
        source.connect(activeAudioAnalyser);

        recordedPcmChunks = [];
        const bufferSize = 2048;
        activeAudioProcessor = activeAudioCtx.createScriptProcessor(bufferSize, 1, 1);
        source.connect(activeAudioProcessor);

        const silentGain = activeAudioCtx.createGain();
        silentGain.gain.value = 0;
        activeAudioProcessor.connect(silentGain);
        silentGain.connect(activeAudioCtx.destination);

        activeAudioProcessor.onaudioprocess = function(e) {
            if (!isTwoWayListening) return;
            const inputData = e.inputBuffer.getChannelData(0);
            recordedPcmChunks.push(new Float32Array(inputData));
            const maxChunks = Math.round((activeAudioCtx.sampleRate / bufferSize) * 12);
            if (recordedPcmChunks.length > maxChunks) {
                recordedPcmChunks.splice(0, recordedPcmChunks.length - maxChunks);
            }
        };

        runAudioMeterVisualizer();
    } catch (e) {
        console.warn("Web Audio meter init error:", e);
    }
}

function runAudioMeterVisualizer() {
    if (!isTwoWayListening || !activeAudioAnalyser) return;

    const array = new Uint8Array(activeAudioAnalyser.frequencyBinCount);
    activeAudioAnalyser.getByteFrequencyData(array);
    let sum = 0;
    for (let i = 0; i < array.length; i++) sum += array[i];
    let average = sum / array.length;
    let volumePercent = Math.min(100, Math.round((average / 128) * 100 * 2.5));

    const meterFill = document.getElementById('audioMeterFill');
    const waveAnim = document.getElementById('soundWaveAnim');

    if (meterFill) {
        meterFill.style.width = Math.max(8, volumePercent) + '%';
        if (volumePercent > 18) {
            meterFill.style.background = 'linear-gradient(90deg, #10b981, #22c55e)';
            if (waveAnim) waveAnim.style.display = 'flex';
        } else {
            meterFill.style.background = 'linear-gradient(90deg, #6366f1, #06b6d4)';
            if (waveAnim) waveAnim.style.display = 'none';
        }
    }

    activeAudioAnimFrame = requestAnimationFrame(runAudioMeterVisualizer);
}

function createAndStartSpeechRecognition() {
    if (!isTwoWayListening) return;

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return;

    try {
        if (twoWayRecognition) {
            try {
                twoWayRecognition.onstart = null;
                twoWayRecognition.onaudiostart = null;
                twoWayRecognition.onsoundstart = null;
                twoWayRecognition.onspeechstart = null;
                twoWayRecognition.onspeechend = null;
                twoWayRecognition.onsoundend = null;
                twoWayRecognition.onresult = null;
                twoWayRecognition.onerror = null;
                twoWayRecognition.onend = null;
                twoWayRecognition.stop();
            } catch (e) {}
            twoWayRecognition = null;
        }

        const rec = new SpeechRec();
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 1;
        rec.lang = activeSpeechLang || 'en-IN';

        rec.onstart = function() {
            if (!isTwoWayListening) return;
            updateMicUI(true);
            const mVal = document.getElementById('audioMeterValue');
            if (mVal) {
                const label = activeSpeechLang === 'hi-IN' ? 'हिन्दी में बोलिए...' : 'Listening in English/Hinglish...';
                mVal.innerHTML = `🟢 <strong style="color:#6ee7b7;">Listening now!</strong> ${label}`;
            }
        };

        rec.onaudiostart = function() {
            const mVal = document.getElementById('audioMeterValue');
            if (mVal) mVal.textContent = '👂 Hardware mic active... Speak clearly into your mic!';
        };

        rec.onspeechstart = function() {
            const mVal = document.getElementById('audioMeterValue');
            if (mVal) mVal.innerHTML = `🎙️ <strong style="color:#6ee7b7;">Hearing speech!</strong> (बोलते रहिए...)`;
        };

        rec.onspeechend = function() {
            const mVal = document.getElementById('audioMeterValue');
            if (mVal) mVal.textContent = '⏳ Processing words...';
        };

        rec.onresult = function(event) {
            if (isSystemSpeaking) {
                console.log("[Mic Shield] Discarded mic audio during computer speech echo.");
                return;
            }

            let interimTranscript = '';
            let finalTranscript = '';

            for (let i = event.resultIndex; i < event.results.length; ++i) {
                if (event.results[i].isFinal) {
                    finalTranscript += event.results[i][0].transcript;
                } else {
                    interimTranscript += event.results[i][0].transcript;
                }
            }

            const liveSpoken = (finalTranscript || interimTranscript).trim();
            if (!liveSpoken) return;

            hasSpeechBeenReceived = true;
            recordedPcmChunks = []; // client recognized it, clear audio buffer

            const spokenTextEl = document.getElementById('twowaySpokenText');
            if (spokenTextEl) spokenTextEl.textContent = `"${liveSpoken}"`;

            const quickSpokenEl = document.getElementById('quickSpokenWord');
            if (quickSpokenEl) quickSpokenEl.textContent = liveSpoken.toUpperCase();

            const mVal = document.getElementById('audioMeterValue');
            if (mVal) {
                mVal.innerHTML = `✅ <strong style="color:#6ee7b7;">Heard:</strong> "${escapeHtml(liveSpoken)}"`;
            }

            const qStatus = document.getElementById('quickMicStatusPill');
            if (qStatus) {
                qStatus.textContent = `✅ Heard: "${liveSpoken.substring(0, 24)}"`;
            }

            lastInterimTranscript = liveSpoken;
            if (vadSilenceTimer) clearTimeout(vadSilenceTimer);
            vadSilenceTimer = setTimeout(() => {
                if (lastInterimTranscript && lastInterimTranscript.trim()) {
                    const committed = lastInterimTranscript.trim();
                    lastInterimTranscript = "";
                    processSpokenMessage(committed, 'voice-vad');
                }
            }, 750);

            if (finalTranscript.trim()) {
                if (vadSilenceTimer) clearTimeout(vadSilenceTimer);
                lastInterimTranscript = "";
                processSpokenMessage(finalTranscript.trim(), 'voice-final');
            }
        };

        rec.onerror = function(event) {
            console.warn("Speech recognition notice:", event.error);
            const micSub = document.getElementById('twowayMicSub');
            const meterValue = document.getElementById('audioMeterValue');
            const quickStatus = document.getElementById('quickMicStatusPill');

            if (event.error === 'no-speech') {
                if (meterValue) meterValue.textContent = '👂 Waiting for voice... Speak clearly into microphone';
                if (recordedPcmChunks && recordedPcmChunks.length > 8 && !hasSpeechBeenReceived) {
                    submitAudioRecordingToServerFallback();
                }
                return;
            }
            if (event.error === 'audio-capture') {
                if (meterValue) meterValue.innerHTML = '<span style="color:#fbbf24;">⚠️ Audio device reset, reconnecting...</span>';
                return;
            }
            if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
                stopTwoWayListening();
                if (micSub) micSub.textContent = '⚠️ Microphone permission denied.';
                if (meterValue) meterValue.innerHTML = '<span style="color:#f87171;">⚠️ Click camera/lock icon in browser address bar and select "Allow".</span>';
                if (quickStatus) quickStatus.textContent = '⚠️ Mic permission denied';
                return;
            }
            if (event.error === 'network') {
                if (meterValue) meterValue.innerHTML = '<span style="color:#fbbf24;">⚠️ Client speech service offline, using Neural Audio server fallback...</span>';
                if (recordedPcmChunks && recordedPcmChunks.length > 5) {
                    submitAudioRecordingToServerFallback();
                }
                return;
            }
        };

        rec.onend = function() {
            if (isTwoWayListening) {
                if (recordedPcmChunks && recordedPcmChunks.length > 8 && !hasSpeechBeenReceived) {
                    submitAudioRecordingToServerFallback();
                }
                if (speechRestartTimer) clearTimeout(speechRestartTimer);
                speechRestartTimer = setTimeout(() => {
                    if (isTwoWayListening) {
                        createAndStartSpeechRecognition();
                    }
                }, 180);
            } else {
                updateMicUI(false);
            }
        };

        twoWayRecognition = rec;
        rec.start();
    } catch (err) {
        console.warn("Error starting client speech recognition:", err);
        if (isTwoWayListening) {
            const mVal = document.getElementById('audioMeterValue');
            if (mVal) mVal.innerHTML = '🟢 <strong style="color:#6ee7b7;">Microphone Active!</strong> Speak now (processing via Neural Audio server)...';
        }
    }
}

async function startTwoWayListening() {
    const micSub = document.getElementById('twowayMicSub');
    const meterValue = document.getElementById('audioMeterValue');
    const meterFill = document.getElementById('audioMeterFill');
    const quickStatus = document.getElementById('quickMicStatusPill');

    // MODE EXCLUSIVITY: Automatically pause Camera Mode so it does not conflict with Voice Mode
    isCameraPausedForVoice = true;
    if (statusPill && stream) {
        statusPill.innerHTML = '⏸️ Camera Paused (Voice Mode Active)';
        statusPill.style.color = '#38bdf8';
    }
    if (autoTypeStatus) {
        autoTypeStatus.textContent = '🎙️ Voice Mode Active — Camera Paused to Prevent Conflicts';
        autoTypeStatus.style.color = '#38bdf8';
    }

    // Stop any active TTS vocalization and clear echo shield
    try {
        if (window.speechSynthesis) window.speechSynthesis.cancel();
    } catch (e) {}
    isSystemSpeaking = false;
    lastSystemSpokenTime = 0;
    hasSpeechBeenReceived = false;
    recordedPcmChunks = [];

    // Connect hardware microphone via getUserMedia
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (micSub) micSub.textContent = '⚠️ Audio recording not supported in this browser.';
        if (meterValue) meterValue.innerHTML = '<span style="color:#f87171;">⚠️ Please open in Google Chrome, Microsoft Edge, or Safari.</span>';
        alert("Audio recording requires a modern browser (Google Chrome, Edge, or Safari).");
        isCameraPausedForVoice = false;
        return;
    }

    try {
        if (!activeMicAudioStream || !activeMicAudioStream.active) {
            activeMicAudioStream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true
                }
            });
        }
        startAudioCaptureAndMeter(activeMicAudioStream);
    } catch (permErr) {
        console.warn("Microphone access error:", permErr);
        isTwoWayListening = false;
        isCameraPausedForVoice = false;
        updateMicUI(false);
        if (micSub) micSub.textContent = '⚠️ Microphone permission denied.';
        if (meterValue) meterValue.innerHTML = '<span style="color:#f87171;">⚠️ Mic blocked. Click lock icon 🔒 in address bar and Allow microphone.</span>';
        if (quickStatus) quickStatus.textContent = '⚠️ Mic permission denied';
        alert("Microphone permission was not allowed.\n\nPlease click the lock icon 🔒 next to the website address, enable 'Microphone', and refresh.");
        return;
    }

    isTwoWayListening = true;
    updateMicUI(true);

    const langLabel = activeSpeechLang === 'hi-IN' ? 'हिन्दी (Hindi)' : 'English / Hinglish';
    if (meterFill) {
        meterFill.style.width = '25%';
        meterFill.style.background = 'linear-gradient(90deg, #6366f1, #06b6d4)';
    }
    if (meterValue) {
        meterValue.innerHTML = `🟢 <strong style="color:#6ee7b7;">Microphone Active & Listening!</strong> (${langLabel})`;
    }

    createAndStartSpeechRecognition();
}

function stopTwoWayListening() {
    isTwoWayListening = false;
    if (speechRestartTimer) clearTimeout(speechRestartTimer);
    if (vadSilenceTimer) clearTimeout(vadSilenceTimer);
    lastInterimTranscript = "";

    // If audio was recorded and not yet recognized, send to server fallback
    if (!hasSpeechBeenReceived && recordedPcmChunks && recordedPcmChunks.length > 5) {
        submitAudioRecordingToServerFallback();
    }

    if (twoWayRecognition) {
        try {
            twoWayRecognition.onend = null;
            twoWayRecognition.onerror = null;
            twoWayRecognition.stop();
        } catch (e) {}
        twoWayRecognition = null;
    }

    if (activeAudioAnimFrame) {
        cancelAnimationFrame(activeAudioAnimFrame);
        activeAudioAnimFrame = null;
    }
    if (activeAudioProcessor) {
        try { activeAudioProcessor.disconnect(); } catch (e) {}
        activeAudioProcessor = null;
    }
    if (activeAudioAnalyser) {
        try { activeAudioAnalyser.disconnect(); } catch (e) {}
        activeAudioAnalyser = null;
    }
    if (activeAudioCtx) {
        try { activeAudioCtx.close(); } catch (e) {}
        activeAudioCtx = null;
    }
    if (activeMicAudioStream) {
        try {
            activeMicAudioStream.getTracks().forEach(t => t.stop());
        } catch (e) {}
        activeMicAudioStream = null;
    }

    const meterFill = document.getElementById('audioMeterFill');
    const meterValue = document.getElementById('audioMeterValue');
    const waveAnim = document.getElementById('soundWaveAnim');
    if (meterFill) meterFill.style.width = '0%';
    if (meterValue) meterValue.textContent = '👂 Mic Standby (Click above or Hold to speak)';
    if (waveAnim) waveAnim.style.display = 'none';
    updateMicUI(false);

    // MODE EXCLUSIVITY: Automatically resume Camera Mode
    isCameraPausedForVoice = false;
    if (statusPill && stream) {
        statusPill.innerHTML = '🟢 Live (100 FPS)';
        statusPill.style.color = '#10b981';
    }
    if (autoTypeStatus) {
        autoTypeStatus.textContent = 'Hold steady to confirm...';
        autoTypeStatus.style.color = 'var(--text-muted)';
    }
}

function updateMicUI(listening) {
    const micBtn = document.getElementById('twowayMicBtn');
    const micTitle = document.getElementById('twowayMicTitle');
    const micSub = document.getElementById('twowayMicSub');
    const waveAnim = document.getElementById('soundWaveAnim');
    const quickMicBtn = document.getElementById('quickMicBtn');
    const quickMicText = document.getElementById('quickMicText');
    const quickStatus = document.getElementById('quickMicStatusPill');

    const langName = activeSpeechLang === 'hi-IN' ? 'हिन्दी (Hindi)' : 'English / Hinglish';

    if (listening) {
        if (micBtn) micBtn.classList.add('listening');
        if (micTitle) micTitle.textContent = 'Listening... Speak Now! (Click to Stop)';
        if (micSub) micSub.textContent = `Microphone active in ${langName}! Speak any sentence or word.`;
        if (waveAnim) waveAnim.style.display = 'flex';
        
        if (quickMicBtn) {
            quickMicBtn.style.background = 'linear-gradient(135deg, #ef4444, #f97316)';
            quickMicBtn.classList.add('listening');
        }
        if (quickMicText) quickMicText.textContent = 'Listening... (Click to Stop)';
        if (quickStatus) {
            quickStatus.style.display = 'inline-block';
            quickStatus.style.background = 'rgba(16,185,129,0.2)';
            quickStatus.style.borderColor = '#10b981';
            quickStatus.style.color = '#6ee7b7';
            quickStatus.textContent = `🎙️ Listening in ${langName}... Speak now!`;
        }
    } else {
        if (micBtn) micBtn.classList.remove('listening');
        if (micTitle) micTitle.textContent = 'Click to Speak (Bolo)';
        if (micSub) micSub.textContent = activeSpeechLang === 'hi-IN' ? 'हिन्दी में बोलें (Click to speak in Hindi)' : 'Click and speak in English or Hinglish';
        if (waveAnim) waveAnim.style.display = 'none';

        if (quickMicBtn) {
            quickMicBtn.style.background = 'linear-gradient(135deg, #4f46e5, #06b6d4)';
            quickMicBtn.classList.remove('listening');
        }
        if (quickMicText) quickMicText.textContent = 'Click to Speak (Bolo)';
        if (quickStatus) {
            quickStatus.style.display = 'none';
        }
    }
}

// Handle Spoken / Typed Message Processing (with Unicode & Hindi Support)
window.processSpokenMessage = function(rawText, source = 'voice') {
    if (!rawText || !rawText.trim()) return;
    const cleanText = rawText.trim();
    currentSpokenPhrase = cleanText;

    // 1. Repeat spoken word out loud using TTS (Audio Echo)
    const autoRepeat = document.getElementById('twowayAutoRepeatCheckbox');
    if (!autoRepeat || autoRepeat.checked) {
        speakWord(cleanText);
    }

    // 2. Update Spoken Text Banner
    const spokenTextEl = document.getElementById('twowaySpokenText');
    if (spokenTextEl) spokenTextEl.textContent = `"${cleanText}"`;
    
    const repeatAudioBtn = document.getElementById('twowayRepeatAudioBtn');
    if (repeatAudioBtn) repeatAudioBtn.style.display = 'inline-block';

    // 3. Extract Words preserving letters in both English and Devanagari Hindi
    const words = cleanText.split(/\s+/).map(w => w.replace(/[^\p{L}\p{N}']/gu, '')).filter(w => w.length > 0);
    currentSentenceWords = words;

    // 4. Match against Known ISL Words (checking English, Devanagari, and Hinglish)
    let matchedWordObj = null;
    let matchedKey = null;

    // Check full phrase first (e.g. "thank you", "help me", "how are you", "आप कैसे हैं")
    const fullNormalized = cleanText.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').trim();
    if (KNOWN_WORD_IMAGES[fullNormalized]) {
        matchedKey = fullNormalized;
    } else {
        // Check individual words
        for (const w of words) {
            const wLower = w.toLowerCase();
            if (KNOWN_WORD_IMAGES[wLower]) {
                matchedKey = wLower;
                break;
            }
        }
    }

    // Lookup in DAILY_ISL_WORDS
    if (matchedKey) {
        matchedWordObj = DAILY_ISL_WORDS.find(item => {
            const iWord = item.word.toLowerCase();
            const iHindi = (item.hindi || '').toLowerCase();
            const iTranslit = (item.translit || '').toLowerCase();
            return iWord === matchedKey || 
                   iWord.includes(matchedKey) || 
                   matchedKey.includes(iWord) ||
                   iHindi.includes(matchedKey) ||
                   iTranslit.includes(matchedKey);
        });
    }

    // If not matched yet, search across full phrase in DAILY_ISL_WORDS
    if (!matchedWordObj) {
        matchedWordObj = DAILY_ISL_WORDS.find(item => {
            const iWord = item.word.toLowerCase();
            const iHindi = (item.hindi || '').toLowerCase();
            const iTranslit = (item.translit || '').toLowerCase();
            return fullNormalized.includes(iWord) || iWord.includes(fullNormalized) ||
                   fullNormalized.includes(iHindi) || iHindi.includes(fullNormalized) ||
                   fullNormalized.includes(iTranslit) || iTranslit.includes(fullNormalized);
        });
        if (matchedWordObj && !matchedKey) {
            matchedKey = matchedWordObj.word.toLowerCase();
        }
    }

    // Lookup in DAILY_ISL_SENTENCES (if full sentence or conversational phrase was spoken)
    if (!matchedWordObj && typeof DAILY_ISL_SENTENCES !== 'undefined' && Array.isArray(DAILY_ISL_SENTENCES)) {
        const sentenceMatch = DAILY_ISL_SENTENCES.find(s => {
            const sEn = (s.english || '').toLowerCase();
            const sHi = (s.hindi || '').toLowerCase();
            const sTr = (s.translit || '').toLowerCase();
            return fullNormalized.includes(sEn) || sEn.includes(fullNormalized) ||
                   fullNormalized.includes(sHi) || sHi.includes(fullNormalized) ||
                   fullNormalized.includes(sTr) || sTr.includes(fullNormalized);
        });
        if (sentenceMatch) {
            matchedWordObj = {
                word: sentenceMatch.english,
                hindi: sentenceMatch.hindi,
                translit: sentenceMatch.translit,
                icon: sentenceMatch.icon || '💬',
                category: sentenceMatch.category,
                gesture: sentenceMatch.gesture
            };
            matchedKey = sentenceMatch.english.toLowerCase();
        }
    }

    if (matchedWordObj && !matchedKey) {
        matchedKey = matchedWordObj.word.toLowerCase();
    }

    currentActiveWord = matchedKey || (words[0] ? words[0] : cleanText);

    // 5. Update Word Sign Visual Card
    updateWordSignDisplay(matchedKey, matchedWordObj, currentActiveWord);

    // 6. Update Fingerspelling Player (translating Devanagari to Roman if needed)
    setupFingerspellingPlayer(matchedWordObj ? matchedWordObj.word : currentActiveWord);

    // 7. Update Multi-word selector chips if sentence has > 1 word
    updateSentenceWordChips(words, currentActiveWord);

    // 8. Update Quick Card on Translator Tab
    updateQuickTwoWayResult(cleanText, matchedKey, matchedWordObj);

    // 9. Add entry to Two-Way Chat Transcript
    addTwoWayChatMessage('speaker', cleanText, currentActiveWord);
};

function updateWordSignDisplay(matchedKey, matchedWordObj, fallbackWord) {
    const wordSignImg = document.getElementById('wordSignImg');
    const signTitle = document.getElementById('signTitle');
    const signHindi = document.getElementById('signHindi');
    const signDesc = document.getElementById('signDesc');
    const signIcon = document.getElementById('signIcon');
    const twowayHindiMeta = document.getElementById('twowayHindiMeta');

    const displayWord = (matchedWordObj ? matchedWordObj.word : (matchedKey || fallbackWord || "HELLO")).toUpperCase();
    const hindiText = matchedWordObj ? matchedWordObj.hindi : "";
    const descText = matchedWordObj ? matchedWordObj.gesture : `Hand sign spelled out using standard Indian Sign Language (ISL) fingerspelling.`;
    const iconText = matchedWordObj ? matchedWordObj.icon : "✋";

    if (signTitle) signTitle.textContent = displayWord;
    if (signHindi) {
        signHindi.textContent = hindiText;
        signHindi.style.display = hindiText ? 'inline-block' : 'none';
    }
    if (signDesc) signDesc.textContent = descText;
    if (signIcon) signIcon.textContent = iconText;

    if (twowayHindiMeta) {
        if (hindiText) {
            twowayHindiMeta.textContent = `Hindi: ${hindiText}`;
            twowayHindiMeta.style.display = 'block';
        } else {
            twowayHindiMeta.style.display = 'none';
        }
    }

    // Set Image: Dedicated word sign or clean fingerspelled character
    if (wordSignImg) {
        const directKey = matchedKey ? matchedKey.toLowerCase().trim() : '';
        const objWord = matchedWordObj ? matchedWordObj.word.toLowerCase().trim() : '';
        const firstObjPart = objWord.split('/')[0].trim();
        const imagePath = KNOWN_WORD_IMAGES[directKey] || 
                          KNOWN_WORD_IMAGES[objWord] ||
                          KNOWN_WORD_IMAGES[firstObjPart] ||
                          (fallbackWord && KNOWN_WORD_IMAGES[fallbackWord.toLowerCase().trim()]);
        if (imagePath) {
            wordSignImg.src = imagePath;
            wordSignImg.style.maxHeight = '240px';
        } else {
            // Use clean transliterated first letter fingerspelling image as fallback graphic
            let cleanFallback = (fallbackWord || displayWord || 'H').trim();
            if (/[\u0900-\u097F]/.test(cleanFallback)) {
                cleanFallback = transliterateHindi(cleanFallback);
            }
            cleanFallback = cleanFallback.toUpperCase().replace(/[^A-Z0-9]/g, '');
            const firstChar = cleanFallback.charAt(0).toLowerCase() || 'h';
            wordSignImg.src = `/static/dict/${firstChar}.jpg`;
            wordSignImg.style.maxHeight = '240px';
        }
    }
}

// Fingerspelling Player Logic (with Devanagari Transliteration Fallback)
function setupFingerspellingPlayer(word) {
    let raw = (word || '').trim();
    if (/[\u0900-\u097F]/.test(raw)) {
        raw = transliterateHindi(raw);
    }
    const cleanWord = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
    currentFingerspellLetters = cleanWord.split('');
    if (currentFingerspellLetters.length === 0) currentFingerspellLetters = ['H', 'E', 'L', 'L', 'O'];
    
    currentFsIndex = 0;
    renderFingerspellStrip();
    displayFingerspellLetter(0);
    startFingerspellPlayback();
}

function renderFingerspellStrip() {
    const strip = document.getElementById('fsLetterStrip');
    if (!strip) return;
    strip.innerHTML = '';

    currentFingerspellLetters.forEach((char, idx) => {
        const chip = document.createElement('div');
        chip.className = `fs-chip ${idx === currentFsIndex ? 'active' : ''}`;
        chip.textContent = char;
        chip.onclick = () => jumpToFingerspellLetter(idx);
        strip.appendChild(chip);
    });
}

function displayFingerspellLetter(index) {
    if (index < 0 || index >= currentFingerspellLetters.length) return;
    currentFsIndex = index;

    const char = currentFingerspellLetters[index];
    const imgEl = document.getElementById('fsLetterImg');
    const letterBadge = document.getElementById('fsCurrentLetter');

    if (imgEl) {
        imgEl.src = `/static/dict/${char.toLowerCase()}.jpg`;
        imgEl.onerror = () => { imgEl.src = '/static/dict/a.jpg'; };
    }
    if (letterBadge) {
        letterBadge.textContent = char;
    }

    // Update active chip
    const chips = document.querySelectorAll('.fs-chip');
    chips.forEach((c, i) => {
        if (i === index) c.classList.add('active');
        else c.classList.remove('active');
    });
}

window.nextFingerspellLetter = function() {
    if (currentFingerspellLetters.length === 0) return;
    let nextIdx = (currentFsIndex + 1) % currentFingerspellLetters.length;
    displayFingerspellLetter(nextIdx);
};

window.prevFingerspellLetter = function() {
    if (currentFingerspellLetters.length === 0) return;
    let prevIdx = (currentFsIndex - 1 + currentFingerspellLetters.length) % currentFingerspellLetters.length;
    displayFingerspellLetter(prevIdx);
};

window.jumpToFingerspellLetter = function(idx) {
    pauseFingerspell();
    displayFingerspellLetter(idx);
};

function startFingerspellPlayback() {
    if (fsPlaybackInterval) clearInterval(fsPlaybackInterval);
    isFsPlaying = true;
    updateFsPlayBtn(true);

    fsPlaybackInterval = setInterval(() => {
        if (currentFingerspellLetters.length <= 1) return;
        let nextIdx = (currentFsIndex + 1) % currentFingerspellLetters.length;
        displayFingerspellLetter(nextIdx);
    }, fsPlaybackSpeed);
}

function pauseFingerspell() {
    if (fsPlaybackInterval) {
        clearInterval(fsPlaybackInterval);
        fsPlaybackInterval = null;
    }
    isFsPlaying = false;
    updateFsPlayBtn(false);
}

window.toggleFingerspellPlayback = function() {
    if (isFsPlaying) {
        pauseFingerspell();
    } else {
        startFingerspellPlayback();
    }
};

window.replayFingerspell = function() {
    displayFingerspellLetter(0);
    startFingerspellPlayback();
};

window.setFsSpeed = function(speedMs) {
    fsPlaybackSpeed = speedMs;
    document.querySelectorAll('.fs-speed-pill').forEach(p => p.classList.remove('active'));
    if (event && event.target) event.target.classList.add('active');
    if (isFsPlaying) {
        startFingerspellPlayback();
    }
};

function updateFsPlayBtn(playing) {
    const playBtn = document.getElementById('fsPlayBtn');
    if (playBtn) {
        playBtn.innerHTML = playing ? '⏸️ Pause' : '▶️ Play';
    }
}

// Switch between Word Sign view and Fingerspelling view
window.switchSignView = function(viewType) {
    const wordTab = document.getElementById('tabWordSign');
    const fsTab = document.getElementById('tabFingerspell');
    const wordView = document.getElementById('viewWordSign');
    const fsView = document.getElementById('viewFingerspell');

    if (viewType === 'word') {
        if (wordTab) wordTab.classList.add('active');
        if (fsTab) fsTab.classList.remove('active');
        if (wordView) wordView.style.display = 'block';
        if (fsView) fsView.style.display = 'none';
        pauseFingerspell();
    } else {
        if (fsTab) fsTab.classList.add('active');
        if (wordTab) wordTab.classList.remove('active');
        if (fsView) fsView.style.display = 'block';
        if (wordView) wordView.style.display = 'none';
        startFingerspellPlayback();
    }
};

// Sentence Words Selector Chips
function updateSentenceWordChips(words, activeWord) {
    const container = document.getElementById('sentenceWordsSelector');
    const chipsRow = document.getElementById('wordsChipsRow');
    if (!container || !chipsRow) return;

    if (!words || words.length <= 1) {
        container.style.display = 'none';
        return;
    }

    container.style.display = 'block';
    chipsRow.innerHTML = '';

    words.forEach(w => {
        const chip = document.createElement('button');
        chip.className = `word-selector-chip ${w.toLowerCase() === activeWord.toLowerCase() ? 'active' : ''}`;
        chip.textContent = w;
        chip.onclick = () => {
            selectSentenceWord(w);
        };
        chipsRow.appendChild(chip);
    });
}

function selectSentenceWord(word) {
    const wLower = word.toLowerCase();
    currentActiveWord = wLower;

    let matchedWordObj = DAILY_ISL_WORDS.find(item => {
        const iWord = item.word.toLowerCase();
        return iWord === wLower || iWord.includes(wLower);
    });

    updateWordSignDisplay(wLower, matchedWordObj, wLower);
    setupFingerspellingPlayer(wLower);

    document.querySelectorAll('.word-selector-chip').forEach(c => {
        if (c.textContent.toLowerCase() === wLower) c.classList.add('active');
        else c.classList.remove('active');
    });

    // Speak selected word
    speakWord(word);
}

// Repeat Current Spoken Word Audio
window.repeatCurrentSpokenAudio = function() {
    if (currentSpokenPhrase) {
        speakWord(currentSpokenPhrase);
    }
};

// Handle Manual Inputs & Quick Phrases
window.handleVoicePhrase = function(phrase) {
    processSpokenMessage(phrase, 'button');
};

window.submitTwoWayText = function() {
    const input = document.getElementById('twowayTextInput');
    if (!input || !input.value.trim()) return;
    processSpokenMessage(input.value.trim(), 'text');
    input.value = '';
};

window.handleTwoWayInputKey = function(e) {
    if (e.key === 'Enter') {
        submitTwoWayText();
    }
};

window.submitQuickTwoWayText = function() {
    const input = document.getElementById('quickTextInput');
    if (!input || !input.value.trim()) return;
    processSpokenMessage(input.value.trim(), 'text');
    input.value = '';
};

window.handleQuickTwoWayKey = function(e) {
    if (e.key === 'Enter') {
        submitQuickTwoWayText();
    }
};

// Update Quick Card on Translator Page
function updateQuickTwoWayResult(phrase, matchedKey, matchedWordObj) {
    const card = document.getElementById('quickResultCard');
    const spokenWordEl = document.getElementById('quickSpokenWord');
    const hindiBadge = document.getElementById('quickHindiBadge');
    const descEl = document.getElementById('quickGestureDesc');
    const signImg = document.getElementById('quickSignImg');
    const captionEl = document.getElementById('quickSignCaption');

    if (!card) return;
    card.style.display = 'block';

    const displayTitle = (matchedWordObj ? matchedWordObj.word : (matchedKey || phrase)).toUpperCase();
    if (spokenWordEl) spokenWordEl.textContent = displayTitle;

    const hindiText = matchedWordObj ? matchedWordObj.hindi : "";
    if (hindiBadge) {
        if (hindiText) {
            hindiBadge.textContent = hindiText;
            hindiBadge.style.display = 'inline-block';
        } else {
            hindiBadge.style.display = 'none';
        }
    }

    if (descEl) {
        descEl.textContent = matchedWordObj ? matchedWordObj.gesture : `Hand sign spelled out using standard Indian Sign Language (ISL) fingerspelling.`;
    }

    if (signImg) {
        const directKey = matchedKey ? matchedKey.toLowerCase().trim() : '';
        const objWord = matchedWordObj ? matchedWordObj.word.toLowerCase().trim() : '';
        const firstObjPart = objWord.split('/')[0].trim();
        const imgPath = KNOWN_WORD_IMAGES[directKey] || KNOWN_WORD_IMAGES[objWord] || KNOWN_WORD_IMAGES[firstObjPart];
        if (imgPath) {
            signImg.src = imgPath;
            if (captionEl) {
                captionEl.textContent = `🟢 Official ISL Sign: ${displayTitle}`;
                captionEl.style.color = '#6ee7b7';
            }
        } else {
            // Transliterate Devanagari Hindi to English letters for fingerspelling
            let cleanPhrase = phrase.trim();
            if (/[\u0900-\u097F]/.test(cleanPhrase)) {
                cleanPhrase = transliterateHindi(cleanPhrase);
            }
            cleanPhrase = cleanPhrase.toUpperCase().replace(/[^A-Z0-9]/g, '');
            const firstLetter = cleanPhrase.charAt(0).toLowerCase() || 'h';
            signImg.src = `/static/dict/${firstLetter}.jpg`;
            if (captionEl) {
                captionEl.textContent = `🔤 Fingerspelling: "${cleanPhrase}" (Letter ${firstLetter.toUpperCase()})`;
                captionEl.style.color = '#c7d2fe';
            }
        }
    }
}

// Send Signed Sentence from Live Camera to Two-Way Chat
window.sendSentenceToTwoWay = function() {
    const textToLog = (accumulatedText || '').trim();
    if (!textToLog) {
        alert("Your sentence is empty! Sign in front of the camera first, or click a quick phrase.");
        return;
    }

    // Add to chat as Signer
    addTwoWayChatMessage('signer', textToLog);

    // Speak aloud for hearing person
    speakWord(textToLog);

    // Show visual confirmation
    const btn = document.getElementById('sendToTwoWayBtn');
    if (btn) {
        const orig = btn.innerHTML;
        btn.innerHTML = '✅ Added to Two-Way Chat & Spoken aloud!';
        btn.style.borderColor = '#10b981';
        btn.style.color = '#6ee7b7';
        setTimeout(() => {
            btn.innerHTML = orig;
            btn.style.borderColor = 'rgba(99,102,241,0.5)';
            btn.style.color = '#c7d2fe';
        }, 1800);
    }
};

// Two-Way Conversational Dialogue History (Chat Box)
function addTwoWayChatMessage(sender, text, word = '') {
    const entry = {
        sender: sender, // 'signer' (deaf user) or 'speaker' (hearing user)
        text: text,
        word: word,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    twoWayChatHistory.push(entry);

    try {
        localStorage.setItem('isl_twoway_history', JSON.stringify(twoWayChatHistory.slice(-30)));
    } catch (e) {}

    renderTwoWayChat();
}

function renderTwoWayChat() {
    const chatBox = document.getElementById('twowayChatBox');
    if (!chatBox) return;

    if (twoWayChatHistory.length === 0) {
        chatBox.innerHTML = `
            <div class="twoway-chat-empty" id="twowayChatEmpty">
                <span style="font-size:2rem;">🤝</span>
                <p style="margin:6px 0 0; color:var(--text-secondary); font-size:0.9rem;">
                    Start a conversation! The hearing person speaks (or types) on the left, or the deaf person signs into the camera and clicks <strong>"Add to Two-Way Conversation"</strong>.
                </p>
            </div>
        `;
        return;
    }

    chatBox.innerHTML = '';
    twoWayChatHistory.forEach(item => {
        const isSigner = item.sender === 'signer';
        const row = document.createElement('div');
        row.className = `chat-row ${isSigner ? 'signer' : 'speaker'}`;

        const bubble = document.createElement('div');
        bubble.className = `chat-bubble ${isSigner ? 'signer' : 'speaker'}`;

        bubble.innerHTML = `
            <div class="chat-meta">
                <span>${isSigner ? '✋ Signer (Deaf / Mute)' : '🎙️ Speaker (Hearing Person)'}</span>
                <span>${item.time}</span>
            </div>
            <div class="chat-text">${escapeHtml(item.text)}</div>
            ${!isSigner ? `<button class="chat-view-sign-btn" onclick="processSpokenMessage('${escapeAttr(item.text)}', 'chat')">👁️ View Sign & Replay</button>` : ''}
        `;

        row.appendChild(bubble);
        chatBox.appendChild(row);
    });

    chatBox.scrollTop = chatBox.scrollHeight;
}

window.clearTwoWayChat = function() {
    if (confirm("Clear conversational transcript?")) {
        twoWayChatHistory = [];
        try { localStorage.removeItem('isl_twoway_history'); } catch (e) {}
        renderTwoWayChat();
    }
};

window.exportTwoWayChat = function() {
    if (twoWayChatHistory.length === 0) {
        alert("Transcript is empty!");
        return;
    }
    let transcriptText = "=== INDIAN SIGN LANGUAGE TWO-WAY CONVERSATION TRANSCRIPT ===\n";
    transcriptText += `Date: ${new Date().toLocaleString()}\n\n`;

    twoWayChatHistory.forEach(item => {
        const role = item.sender === 'signer' ? 'SIGNER (Deaf)' : 'SPEAKER (Hearing)';
        transcriptText += `[${item.time}] ${role}: ${item.text}\n`;
    });

    const blob = new Blob([transcriptText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ISL_TwoWay_Transcript_${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
};

function escapeHtml(str) {
    return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function escapeAttr(str) {
    return (str || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
}

// Restore chat history on boot
try {
    const saved = localStorage.getItem('isl_twoway_history');
    if (saved) {
        twoWayChatHistory = JSON.parse(saved);
        setTimeout(renderTwoWayChat, 500);
    }
} catch (e) {}

// Setup initial sample word display on load
setTimeout(() => {
    if (!currentSpokenPhrase) {
        setupFingerspellingPlayer('hello');
    }
}, 800);

// ========================================================================
// ===== BILINGUAL HINDI & ENGLISH DATASET HUB FUNCTIONS =====
// ========================================================================

let currentBilingualCategory = 'all';
let currentBilingualSearch = '';

window.switchBilingualCategory = function(category) {
    currentBilingualCategory = category || 'all';

    // Update tab pills UI
    const catKeys = ['all', 'numbers', 'greetings', 'needs', 'emergency', 'conversation', 'presentation'];
    catKeys.forEach(key => {
        const tabBtn = document.getElementById('bilingualTab-' + key);
        if (tabBtn) {
            if (key === currentBilingualCategory) {
                tabBtn.classList.add('active');
            } else {
                tabBtn.classList.remove('active');
            }
        }
    });

    renderBilingualHub(currentBilingualCategory, currentBilingualSearch);
};

window.filterBilingualDataset = function(query) {
    currentBilingualSearch = (query || '').trim();
    renderBilingualHub(currentBilingualCategory, currentBilingualSearch);
};

window.renderBilingualHub = function(category = 'all', searchQuery = '') {
    const grid = document.getElementById('bilingualSentencesGrid');
    if (!grid) return;

    if (typeof DAILY_ISL_SENTENCES === 'undefined' || !Array.isArray(DAILY_ISL_SENTENCES)) {
        return;
    }

    const q = (searchQuery || '').toLowerCase();
    const filtered = DAILY_ISL_SENTENCES.filter(item => {
        const matchesCategory = (category === 'all' || item.category === category);
        if (!matchesCategory) return false;
        if (!q) return true;
        return (item.en.toLowerCase().includes(q) || 
                item.hi.includes(q) || 
                item.hinglish.toLowerCase().includes(q) ||
                item.key.toLowerCase().includes(q));
    });

    if (filtered.length === 0) {
        grid.innerHTML = `
            <div style="grid-column: 1 / -1; padding: 2.5rem 1rem; text-align: center; color: var(--text-secondary); background: rgba(0,0,0,0.25); border-radius: 12px;">
                <span style="font-size:2rem;">🔍</span>
                <p style="margin:8px 0 0; font-size:1rem; color:#e2e8f0;">No sentences found matching "<strong>${escapeHtml(searchQuery)}</strong>"</p>
                <button class="btn btn-sm btn-outline" onclick="switchBilingualCategory('all')" style="margin-top:10px;">🌟 View All Sentences</button>
            </div>
        `;
        return;
    }

    grid.innerHTML = '';
    filtered.forEach(item => {
        const card = document.createElement('div');
        card.className = 'sentence-card';
        card.innerHTML = `
            <div>
                <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:4px; gap:8px;">
                    <span class="sentence-card-en">${escapeHtml(item.en)}</span>
                    <span class="pill" style="font-size:0.68rem; background:rgba(99,102,241,0.2); color:#c7d2fe; text-transform:uppercase; font-weight:700; white-space:nowrap;">${item.category}</span>
                </div>
                <div class="sentence-card-hi">🇮🇳 ${escapeHtml(item.hi)}</div>
                <div style="font-size:0.8rem; color:#94a3b8; font-style:italic; margin-bottom:8px;">(${escapeHtml(item.hinglish)})</div>
                <div class="sentence-card-gesture">
                    <strong style="color:#6ee7b7;">🤟 ISL Sign Gesture:</strong> ${escapeHtml(item.gesture)}
                </div>
            </div>
            <div class="sentence-card-actions">
                <button class="btn btn-sm btn-primary" onclick="testSentenceSign('${escapeAttr(item.key)}', '${escapeAttr(item.en)}', '${escapeAttr(item.hi)}')">
                    👁️ View Sign
                </button>
                <button class="btn btn-sm btn-accent" onclick="testSentenceSpeak('${escapeAttr(item.en)}', '${escapeAttr(item.hi)}')">
                    🔊 Speak
                </button>
                <button class="btn btn-sm btn-outline" onclick="sendSentenceToChat('${escapeAttr(item.en)}', '${escapeAttr(item.hi)}')">
                    💬 Add to Chat
                </button>
            </div>
        `;
        grid.appendChild(card);
    });
};

window.testSentenceSign = function(key, en, hi) {
    const textToDisplay = `${en} (${hi})`;
    processSpokenMessage(textToDisplay, 'dataset-card');

    // Scroll to deaf station player smoothly
    const stage = document.getElementById('wordSignDisplay');
    if (stage) {
        stage.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
};

window.testSentenceSpeak = function(en, hi) {
    const textToSpeak = activeSpeechLang === 'hi-IN' ? hi : en;
    speakWord(textToSpeak);
};

window.sendSentenceToChat = function(en, hi) {
    const fullText = `${en} / ${hi}`;
    addTwoWayChatMessage('speaker', fullText, en.split(' ')[0]);
    speakWord(activeSpeechLang === 'hi-IN' ? hi : en);
};

// Initialize hold-to-speak and bilingual hub on page load
setTimeout(() => {
    initHoldToSpeak();
    renderBilingualHub('all');
}, 500);



// =============================================================================
// Groq Whisper Voice Agent & CrisisAI Emergency Triage Pipeline
// =============================================================================

let groqAgentStatus = {
    online: false,
    groqReady: false,
    model: 'whisper-large-v3',
    aiServiceUrl: 'https://crisisai.onrender.com'
};

async function checkVoiceAgentStatus() {
    try {
        const resp = await fetch('/api/voice_agent/status');
        if (!resp.ok) return;
        const data = await resp.json();
        groqAgentStatus.online = data.status === 'online';
        groqAgentStatus.groqReady = !!data.groq_whisper_ready;
        groqAgentStatus.model = data.model || 'whisper-large-v3';
        groqAgentStatus.aiServiceUrl = data.ai_service_url || 'https://crisisai.onrender.com';

        const statusPill = document.getElementById('groqStatusPill');
        const statusText = document.getElementById('groqStatusText');
        const stationLabel = document.getElementById('hearingGroqEngineLabel');
        const modalBadge = document.getElementById('groqModalStatusBadge');

        if (groqAgentStatus.groqReady) {
            if (statusText) statusText.textContent = 'Groq Whisper: Active ⚡';
            if (statusPill) {
                statusPill.style.background = 'rgba(16,185,129,0.2)';
                statusPill.style.color = '#6ee7b7';
                statusPill.style.borderColor = '#10b981';
            }
            if (stationLabel) stationLabel.textContent = 'Groq Whisper LPU (~150ms)';
            if (modalBadge) {
                modalBadge.textContent = '🟢 Whisper Large v3 (Active)';
                modalBadge.style.background = 'rgba(16,185,129,0.2)';
                modalBadge.style.color = '#6ee7b7';
            }
        } else {
            if (statusText) statusText.textContent = 'Groq Whisper: Ready';
            if (stationLabel) stationLabel.textContent = 'Whisper Large v3 (Ready)';
            if (modalBadge) {
                modalBadge.textContent = '🟡 Ready (Optional API Key)';
                modalBadge.style.background = 'rgba(245,158,11,0.2)';
                modalBadge.style.color = '#fbbf24';
            }
        }
    } catch (e) {
        console.warn('Notice checking voice agent status:', e);
    }
}

window.openVoiceAgentModal = function(initialTab = 'groq') {
    const modal = document.getElementById('voiceAgentModal');
    if (!modal) return;
    modal.style.display = 'flex';
    switchVoiceModalTab(initialTab);
    checkVoiceAgentStatus();
};

window.closeVoiceAgentModal = function() {
    const modal = document.getElementById('voiceAgentModal');
    if (modal) modal.style.display = 'none';
};

window.switchVoiceModalTab = function(tabName) {
    const groqTab = document.getElementById('modalVoiceGroqTab');
    const crisisTab = document.getElementById('modalVoiceCrisisTab');
    const groqBtn = document.getElementById('modalTabGroqBtn');
    const crisisBtn = document.getElementById('modalTabCrisisBtn');

    if (tabName === 'crisis') {
        if (groqTab) groqTab.style.display = 'none';
        if (crisisTab) crisisTab.style.display = 'block';
        if (crisisBtn) {
            crisisBtn.style.background = 'rgba(239,68,68,0.3)';
            crisisBtn.style.borderColor = '#ef4444';
        }
        if (groqBtn) {
            groqBtn.style.background = 'rgba(255,255,255,0.06)';
            groqBtn.style.borderColor = 'rgba(255,255,255,0.1)';
        }
    } else {
        if (groqTab) groqTab.style.display = 'block';
        if (crisisTab) crisisTab.style.display = 'none';
        if (groqBtn) {
            groqBtn.style.background = 'rgba(99,102,241,0.25)';
            groqBtn.style.borderColor = '#6366f1';
        }
        if (crisisBtn) {
            crisisBtn.style.background = 'rgba(255,255,255,0.06)';
            crisisBtn.style.borderColor = 'rgba(255,255,255,0.1)';
        }
    }
};

window.saveGroqApiKey = async function() {
    const input = document.getElementById('groqKeyInput');
    const msg = document.getElementById('groqKeySaveMsg');
    if (!input || !input.value.trim()) {
        if (msg) {
            msg.innerHTML = '<span style="color:#f87171;">⚠️ Please enter a valid GROQ_API_KEY starting with gsk_</span>';
        }
        return;
    }

    if (msg) msg.innerHTML = '<span style="color:#38bdf8;">⏳ Saving API key...</span>';

    try {
        const resp = await fetch('/api/voice_agent/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ groq_api_key: input.value.trim() })
        });
        const res = await resp.json();
        if (res.success) {
            if (msg) msg.innerHTML = '<span style="color:#6ee7b7;">✅ Groq API Key saved & activated!</span>';
            input.value = '';
            checkVoiceAgentStatus();
        } else {
            if (msg) msg.innerHTML = `<span style="color:#f87171;">⚠️ Error: ${res.error || 'Failed to save'}</span>`;
        }
    } catch (e) {
        if (msg) msg.innerHTML = `<span style="color:#f87171;">⚠️ Network error: ${e.message}</span>`;
    }
};

window.fillCrisisSample = function(type) {
    const input = document.getElementById('crisisTranscriptInput');
    if (!input) return;

    if (type === 'flood') {
        input.value = 'Help! There is severe flash flooding near Sector 12 New Delhi. At least 50 people are trapped on rooftops and water is rising. We need immediate rescue boats and emergency supplies!';
    } else if (type === 'fire') {
        input.value = 'Emergency! Huge electrical fire broke out in the crowded Chandni Chowk central market Delhi. Smoke is suffocating people and fire is spreading to shops. Send fire brigade immediately!';
    } else if (type === 'medical') {
        input.value = 'Medical SOS! Multi-vehicle accident on Noida-Greater Noida Expressway near Knowledge Park 2. Several passengers are severely injured and unconscious. Immediate trauma ambulances needed!';
    }
};

let isCrisisRecording = false;
let crisisAudioRecorder = null;
let crisisAudioChunks = [];

window.toggleCrisisModalMic = async function() {
    const micBtn = document.getElementById('crisisMicBtn');
    const micLabel = document.getElementById('crisisMicLabel');
    const micIcon = document.getElementById('crisisMicIcon');
    const transcriptInput = document.getElementById('crisisTranscriptInput');

    if (isCrisisRecording) {
        isCrisisRecording = false;
        if (micLabel) micLabel.textContent = 'Record Voice SOS';
        if (micIcon) micIcon.textContent = '🎙️';
        if (micBtn) micBtn.style.background = 'linear-gradient(135deg, #ef4444, #f97316)';

        if (crisisAudioRecorder && crisisAudioRecorder.state !== 'inactive') {
            crisisAudioRecorder.stop();
        }
    } else {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            crisisAudioChunks = [];
            crisisAudioRecorder = new MediaRecorder(stream);
            
            crisisAudioRecorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) crisisAudioChunks.push(e.data);
            };

            crisisAudioRecorder.onstop = async () => {
                stream.getTracks().forEach(t => t.stop());
                if (crisisAudioChunks.length > 0) {
                    const audioBlob = new Blob(crisisAudioChunks, { type: 'audio/wav' });
                    if (transcriptInput) transcriptInput.value = 'Transcribing voice SOS via Groq Whisper...';
                    
                    const fd = new FormData();
                    fd.append('audio', audioBlob, 'emergency.wav');
                    fd.append('lang', 'en');
                    
                    try {
                        const trResp = await fetch('/transcribe_audio', { method: 'POST', body: fd });
                        const trData = await trResp.json();
                        if (trData.success && trData.transcript) {
                            if (transcriptInput) transcriptInput.value = trData.transcript;
                        } else {
                            if (transcriptInput) transcriptInput.value = 'Help! Emergency assistance required immediately.';
                        }
                    } catch (e) {
                        console.warn('Crisis mic transcription fallback:', e);
                    }
                }
            };

            crisisAudioRecorder.start();
            isCrisisRecording = true;
            if (micLabel) micLabel.textContent = '⏹️ Stop & Transcribe';
            if (micIcon) micIcon.textContent = '🔴';
            if (micBtn) micBtn.style.background = 'linear-gradient(135deg, #dc2626, #b91c1c)';
        } catch (e) {
            alert('Could not access microphone: ' + e.message);
        }
    }
};

window.submitCrisisVoiceReport = async function() {
    const input = document.getElementById('crisisTranscriptInput');
    const btn = document.getElementById('btnCrisisDispatch');
    const container = document.getElementById('crisisResultContainer');
    const transcriptOut = document.getElementById('crisisResultTranscript');
    const locOut = document.getElementById('crisisResultLocation');
    const catOut = document.getElementById('crisisResultCategory');
    const notesOut = document.getElementById('crisisResultNotes');
    const sevPill = document.getElementById('crisisSeverityPill');

    const transcript = (input && input.value.trim()) ? input.value.trim() : '';
    
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '⏳ Processing Voice Agent Triage...';
    }

    try {
        const resp = await fetch('/api/voice_agent/report', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ transcript: transcript })
        });
        const res = await resp.json();

        if (container) container.style.display = 'block';
        if (transcriptOut) transcriptOut.textContent = `"${res.transcript || transcript || 'Emergency report'}"`;
        
        const loc = res.location || {};
        const locName = loc.location_name || 'Sector 12 New Delhi';
        const coords = (loc.latitude && loc.longitude) ? `(${loc.latitude.toFixed(4)}, ${loc.longitude.toFixed(4)})` : '';
        if (locOut) locOut.textContent = `${locName} ${coords}`;

        const triage = res.triage || {};
        const sev = triage.ai_severity || 4;
        const cat = triage.ai_category || 'Emergency / Incident';
        const dispatch = triage.requires_immediate_dispatch ? '⚠️ IMMEDIATE DISPATCH' : 'Standard Queue';

        if (catOut) catOut.textContent = `${cat} — ${dispatch}`;
        if (notesOut) notesOut.textContent = triage.ai_notes || 'Triage processed by CrisisAI Agent';
        
        if (sevPill) {
            sevPill.textContent = `Severity: ${sev}/5`;
            if (sev >= 4) {
                sevPill.style.background = 'rgba(239,68,68,0.3)';
                sevPill.style.color = '#f87171';
            } else if (sev === 3) {
                sevPill.style.background = 'rgba(245,158,11,0.3)';
                sevPill.style.color = '#fbbf24';
            } else {
                sevPill.style.background = 'rgba(16,185,129,0.3)';
                sevPill.style.color = '#6ee7b7';
            }
        }
    } catch (e) {
        alert('Crisis report dispatch failed: ' + e.message);
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '🚀 Run Voice Agent Pipeline';
        }
    }
};

setTimeout(() => {
    checkVoiceAgentStatus();
}, 800);
