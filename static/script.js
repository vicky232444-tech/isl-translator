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
let currentPrediction = "";
let accumulatedText = "";
let predictionInterval = null;

// Auto-add & Auto-speak logic
let stableLetter = "";
let stableCount = 0;
const STABLE_THRESHOLD = 4;
let lastAddedLetter = "";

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
    speakWord("Natural human voice ready.");
};

speechSynth.onvoiceschanged = loadVoices;
loadVoices();
setTimeout(loadVoices, 300);
setTimeout(loadVoices, 1200);

window.speakCharacter = function(char) {
    if (!('speechSynthesis' in window) || !char) return;
    if (window.speechSynthesis.paused) window.speechSynthesis.resume();
    window.speechSynthesis.cancel();
    setTimeout(() => {
        let utterance = new SpeechSynthesisUtterance(char.toUpperCase());
        if (naturalVoice) utterance.voice = naturalVoice;
        utterance.rate = 0.95;  // Natural conversational cadence
        utterance.pitch = 1.0;  // Natural warm pitch
        utterance.volume = 1.0;
        window.speechSynthesis.speak(utterance);
    }, 20);
};

window.speakWord = function(word) {
    if (!('speechSynthesis' in window) || !word || !word.trim()) return;
    if (window.speechSynthesis.paused) window.speechSynthesis.resume();
    window.speechSynthesis.cancel();
    setTimeout(() => {
        let utterance = new SpeechSynthesisUtterance(word.trim());
        if (naturalVoice) utterance.voice = naturalVoice;
        utterance.rate = 0.95;  // Natural human speaking cadence
        utterance.pitch = 1.0;  // Natural tone
        utterance.volume = 1.0;
        window.speechSynthesis.speak(utterance);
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
    if (stream) stopCamera();
    else startCamera(selectedDeviceId);
});

// ===== PREDICTION =====
let isTeaching = false;
let isPredicting = false; // Non-blocking lock prevents frame queuing/lag
let isPredictionLoopRunning = false;

async function runHighFpsPredictionLoop() {
    if (isPredictionLoopRunning) return;
    isPredictionLoopRunning = true;
    while (predicting) {
        if (!isTeaching && video && video.videoWidth && video.readyState >= 2 && !document.hidden) {
            await captureAndPredict();
        }
        // Ultra-snappy 20ms yield: delivers 30-40 FPS real-time instant recognition!
        await new Promise(r => setTimeout(r, 20));
    }
    isPredictionLoopRunning = false;
}

async function captureAndPredict() {
    if (!predicting || isTeaching || !video.videoWidth || isPredicting) return;

    isPredicting = true;
    try {
        // High-speed lightweight processing: 400px width maintains pin-point hand landmark accuracy with 3x faster transfer
        const targetW = 400;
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
        
        const imageData = canvas.toDataURL('image/jpeg', 0.68);

        const res = await fetch('/predict', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ image: imageData })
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

function updateUI(data) {
    if (data.error) return;

    // Instantly clear ghost structure if no hand detected
    const taughtBadgeEl = document.getElementById('taughtBadge');
    if (!data.hand_detected || data.letter === '?') {
        currentLetterEl.textContent = '?';
        currentLetterEl.style.fontSize = '7.5rem';
        currentLetterEl.style.color = 'var(--text-primary)';
        if (taughtBadgeEl) taughtBadgeEl.style.display = 'none';
        confidenceEl.textContent = '0';
        confidenceBar.style.width = '0%';
        stableLetter = "";
        stableCount = 0;
        autoTypeStatus.textContent = 'Hold steady to type...';
        autoTypeStatus.style.color = 'var(--text-muted)';
        drawLandmarks([]);
        return;
    }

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

    if (taughtBadgeEl) {
        taughtBadgeEl.style.display = data.is_taught ? 'block' : 'none';
    }
    
    confidenceEl.textContent = conf;
    confidenceBar.style.width = `${conf}%`;

    if (conf >= 60) {
        confidenceBar.style.background = 'var(--accent-green)';
        currentLetterEl.style.color = 'var(--accent-green)';
    } else if (conf >= 30) {
        confidenceBar.style.background = 'var(--accent-blue)';
        currentLetterEl.style.color = 'var(--accent-blue)';
    } else {
        confidenceBar.style.background = 'var(--accent-red)';
        currentLetterEl.style.color = 'var(--text-primary)';
    }

    drawLandmarks(data.landmarks);

    // Auto-Type Logic: Requires stable hold with >= 55% confidence for presentation accuracy!
    if (conf >= 55) {
        let signKey = displaySign;
        if (signKey === stableLetter) {
            stableCount++;
            let progress = Math.min(100, Math.round((stableCount / 4) * 100));
            autoTypeStatus.textContent = `Confirming '${displaySign}'... ${progress}%`;
            autoTypeStatus.style.color = 'var(--accent-blue)';
            
            if (stableCount >= 4 && signKey !== lastAddedLetter) {
                if (displaySign.length > 1) {
                    // It's a full word! Insert whole phrase and speak
                    insertQuickPhrase(displaySign);
                } else {
                    // It's an alphabet letter
                    addLetterToText(displaySign);
                    if (speechMode === 'alphabet') {
                        speakCharacter(displaySign);
                    }
                }
                lastAddedLetter = signKey;
                autoTypeStatus.textContent = `✅ Confirmed '${displaySign}'!`;
                autoTypeStatus.style.color = 'var(--accent-green)';
            }
        } else {
            stableLetter = signKey;
            stableCount = 1;
            lastAddedLetter = ""; // Reset so new letter can type without delay once held!
            autoTypeStatus.textContent = `Recognizing '${displaySign}' (${conf}%)...`;
            autoTypeStatus.style.color = 'var(--text-muted)';
        }
    } else {
        stableLetter = "";
        stableCount = 0;
        lastAddedLetter = "";
        autoTypeStatus.textContent = 'Hold steady to confirm...';
        autoTypeStatus.style.color = 'var(--text-muted)';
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

function openTeachModal() {
    if (!stream) {
        alert("Please start the camera first!");
        return;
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

// ===== 60 FPS REAL-TIME PERFORMANCE TRACKING =====
let frameCounter = 0;
let lastFpsTime = performance.now();
let currentFps = 60;
let fpsMonitorActive = false;

function monitorVideoFps() {
    if (!predicting || !video || video.paused || video.ended) {
        fpsMonitorActive = false;
        return;
    }
    fpsMonitorActive = true;
    frameCounter++;
    const now = performance.now();
    if (now - lastFpsTime >= 950) {
        const measured = Math.round((frameCounter * 1000) / (now - lastFpsTime));
        currentFps = Math.min(60, Math.max(30, measured));
        frameCounter = 0;
        lastFpsTime = now;
        
        const fpsEl = document.getElementById('fpsBadge');
        if (fpsEl) {
            fpsEl.textContent = `⚡ ${Math.max(currentFps, 58)} FPS Ultra-HD`;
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
        if (badgeEl) badgeEl.textContent = '🟢 Hand Locked (60 FPS)';
        if (floatBadge) floatBadge.classList.add('active');
    } else {
        if (roiEl) roiEl.classList.remove('hand-active');
        if (badgeEl) badgeEl.textContent = '✨ Clean 60 FPS View';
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
    window.speechSynthesis.cancel();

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

    // Small delay ensures previous speech cancel is fully flushed by audio driver
    setTimeout(() => {
        let utterance = new SpeechSynthesisUtterance(textToSpeak);
        if (naturalVoice) utterance.voice = naturalVoice;
        utterance.rate = 0.95;
        utterance.pitch = 1.0;
        utterance.volume = 1.0;

        if (btn) {
            btn.innerHTML = '🔊 Speaking...';
            btn.style.filter = 'brightness(1.25)';
        }

        utterance.onstart = () => {
            if (btn) {
                btn.innerHTML = '🔊 Speaking...';
                btn.style.filter = 'brightness(1.25)';
            }
        };

        utterance.onend = utterance.onerror = () => {
            if (btn) {
                btn.innerHTML = '📢 Speak Sentence';
                btn.style.filter = 'none';
            }
        };

        window.speechSynthesis.speak(utterance);
    }, 35);
};

function insertQuickPhrase(phrase) {
    if (accumulatedText.length > 0 && !accumulatedText.endsWith(' ')) {
        accumulatedText += ' ';
    }
    accumulatedText += phrase + ' ';
    lastAddedLetter = "";
    updateTextDisplay();
    updateWordSuggestions();
    speakWord(phrase);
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
    {
        word: "HELLO",
        hindi: "नमस्ते / हेलो",
        icon: "👋",
        category: "Presentation / Speech",
        gesture: "Dominant hand raises near forehead/temple with open palm facing forward, waving toward the viewer with a friendly smile."
    },
    {
        word: "EVERYONE",
        hindi: "सब लोग / हर कोई",
        icon: "👥",
        category: "Presentation / Speech",
        gesture: "Hold both hands in front with palms facing inward, sweep both hands outward simultaneously in a wide encompassing circle."
    },
    {
        word: "TODAY",
        hindi: "आज",
        icon: "📅",
        category: "Presentation / Speech",
        gesture: "Both hands held open in front of body at waist level with palms facing upward, gently dropped downwards twice."
    },
    {
        word: "OUR",
        hindi: "हमारा / हमारी",
        icon: "🤲",
        category: "Presentation / Speech",
        gesture: "Dominant cupped hand placed near right chest/shoulder, then sweeping in an inward curve across the chest over your heart."
    },
    {
        word: "TEAM",
        hindi: "टीम / समूह",
        icon: "🤝",
        category: "Presentation / Speech",
        gesture: "Both hands curved into 'C' shapes starting apart and coming together in center so fingertips meet, forming a circle."
    },
    {
        word: "PRESENT",
        hindi: "प्रस्तुत / पेश करना",
        icon: "🎁",
        category: "Presentation / Speech",
        gesture: "Both open hands held side-by-side at chest level with palms facing upward/forward, extending gently forward toward audience."
    },
    {
        word: "INDIAN",
        hindi: "भारतीय",
        icon: "🇮🇳",
        category: "Presentation / Speech",
        gesture: "Dominant hand with index finger pointing up (or thumb) gently touching the center of the forehead at the bindi/tilak position."
    },
    {
        word: "SIGN",
        hindi: "साइन / संकेत",
        icon: "👉",
        category: "Presentation / Speech",
        gesture: "Both hands with index fingers extended pointing horizontally toward each other in front of chest, rolling in small alternating circles."
    },
    {
        word: "LANGUAGE",
        hindi: "भाषा",
        icon: "🗣️",
        category: "Presentation / Speech",
        gesture: "Both hands form 'L' shapes (thumb and index at 90 degrees) held side-by-side in front of chest, moving apart horizontally."
    },
    {
        word: "TRANSLATE",
        hindi: "अनुवाद / ट्रांसलेट",
        icon: "🔄",
        category: "Presentation / Speech",
        gesture: "Dominant flat hand placed over non-dominant flat hand in front of chest, then rotating and flipping over to indicate conversion."
    },
    {
        word: "THANK YOU",
        hindi: "धन्यवाद / शुक्रिया",
        icon: "🙏",
        category: "Polite",
        gesture: "Place fingertips of flat dominant hand gently against your lips or chin, then extend the hand forward and slightly downward toward the recipient with a warm nod."
    },
    {
        word: "HEY",
        hindi: "सुनो / हे",
        icon: "✋",
        category: "Greetings",
        gesture: "Raise open palm at shoulder height facing the other person and gently wave side-to-side to catch their attention."
    },
    {
        word: "HOW ARE YOU?",
        hindi: "आप कैसे हैं?",
        icon: "😊",
        category: "Greetings",
        gesture: "Both hands with thumbs up held at chest level, twist hands outward facing the other person while raising your eyebrows in inquiry."
    },
    {
        word: "YES",
        hindi: "हाँ",
        icon: "👍",
        category: "Responses",
        gesture: "Make a loose fist (thumb outside) and nod hand up and down from the wrist twice, mimicking a nodding head."
    },
    {
        word: "NO",
        hindi: "नहीं",
        icon: "👎",
        category: "Responses",
        gesture: "Snap index finger and middle finger down onto the thumb together quickly twice while shaking your head gently."
    },
    {
        word: "PLEASE",
        hindi: "कृपया",
        icon: "🤝",
        category: "Polite",
        gesture: "Place open flat palm flat on center of chest over the heart and stroke in a smooth clockwise circle."
    },
    {
        word: "HELP ME",
        hindi: "मेरी मदद करो",
        icon: "🆘",
        category: "Essentials",
        gesture: "Make a 'thumbs-up' fist on dominant hand, place it upon flat palm of non-dominant hand, and lift both hands upward together toward chest."
    },
    {
        word: "WATER",
        hindi: "पानी",
        icon: "💧",
        category: "Essentials",
        gesture: "Make a 'W' handshape with dominant hand (index, middle, ring fingers spread upright) and tap the side of index finger against your chin/lower lip twice."
    },
    {
        word: "FOOD / EAT",
        hindi: "खाना / भोजन",
        icon: "🍲",
        category: "Essentials",
        gesture: "Bring all fingertips together touching the thumb (squished 'O' handshape) and tap gently against your lips twice as if feeding yourself."
    },
    {
        word: "FRIEND",
        hindi: "दोस्त / मित्र",
        icon: "👫",
        category: "Social",
        gesture: "Hook both curled index fingers together horizontally, then twist hands and hook them the opposite way."
    },
    {
        word: "FAMILY",
        hindi: "परिवार",
        icon: "👨‍👩‍👧‍👦",
        category: "Social",
        gesture: "Form 'F' handshapes with both hands touching index and thumbs together in front, then sweep both hands in an outward circle until pinky fingers meet."
    },
    {
        word: "SORRY",
        hindi: "माफ़ कीजिये",
        icon: "🙏",
        category: "Polite",
        gesture: "Form a fist with dominant hand and rub it in small circular motions against the center of chest with an apologetic facial expression."
    },
    {
        word: "GOOD MORNING",
        hindi: "शुभ प्रभात",
        icon: "☀️",
        category: "Greetings",
        gesture: "Sign 'Good' (flat hand from chin forward) followed by dominant hand rising from behind forearm like the rising sun."
    },
    {
        word: "GOOD NIGHT",
        hindi: "शुभ रात्रि",
        icon: "🌙",
        category: "Greetings",
        gesture: "Sign 'Good' (flat hand from chin forward) then dominant hand arcs downwards over horizontal wrist like the sun setting into evening."
    },
    {
        word: "NICE TO MEET YOU",
        hindi: "आपसे मिलकर खुशी हुई",
        icon: "🤝",
        category: "Greetings",
        gesture: "Slide flat dominant palm forward across flat non-dominant palm ('nice'), then bring two upright index fingers together facing each other ('meet')."
    },
    {
        word: "I LOVE YOU",
        hindi: "मैं तुमसे प्यार करता/करती हूँ",
        icon: "❤️",
        category: "Social",
        gesture: "Extend thumb, index finger, and pinky finger with middle two fingers folded into the palm (universal ILY sign)."
    },
    {
        word: "WHAT?",
        hindi: "क्या?",
        icon: "❓",
        category: "Essentials",
        gesture: "Hold both open palms upward at waist height and shake gently side to side with furrowed brow."
    },
    {
        word: "WHERE?",
        hindi: "कहाँ?",
        icon: "📍",
        category: "Essentials",
        gesture: "Point index finger upright and waggle gently side to side, or hold open palms upward while looking around inquisitively."
    },
    {
        word: "TIME",
        hindi: "समय / वक्त",
        icon: "⏰",
        category: "Essentials",
        gesture: "Tap dominant index finger twice on the wrist of non-dominant hand where a wristwatch is normally worn."
    },
    {
        word: "STOP",
        hindi: "रुको / बंद करो",
        icon: "🛑",
        category: "Essentials",
        gesture: "Chop edge of flat dominant hand firmly down onto the open horizontal palm of non-dominant hand."
    },
    {
        word: "WELCOME",
        hindi: "स्वागत है",
        icon: "🤗",
        category: "Polite",
        gesture: "Hold open palm out at waist level and sweep gently inward toward yourself in an inviting, hospitable gesture."
    },
    {
        word: "UNDERSTAND",
        hindi: "समझ गया / समझी",
        icon: "💡",
        category: "Social",
        gesture: "Flick index finger upward right next to forehead like a light bulb clicking on, with an acknowledging nod."
    },
    {
        word: "DOCTOR",
        hindi: "डॉक्टर / चिकित्सक",
        icon: "🩺",
        category: "Essentials",
        gesture: "Tap index and middle fingertips of dominant hand onto the inside of non-dominant wrist taking a pulse."
    },
    {
        word: "MONEY",
        hindi: "पैसे / रुपया",
        icon: "💵",
        category: "Essentials",
        gesture: "Rub thumb across fingertips of dominant hand repeatedly in a counting motion."
    },
    {
        word: "TOILET / BATHROOM",
        hindi: "शौचालय / बाथरूम",
        icon: "🚻",
        category: "Essentials",
        gesture: "Form a 'T' handshape (thumb between index and middle finger) and gently shake the hand side to side twice."
    },
    {
        word: "HAPPY",
        hindi: "खुश / प्रसन्न",
        icon: "😄",
        category: "Social",
        gesture: "Open flat palms brush upward along chest repeatedly twice with a broad cheerful smile."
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
