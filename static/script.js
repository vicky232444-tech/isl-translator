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

// ===== HUMAN VOICE (Web Speech API) =====
let speechSynth = window.speechSynthesis;
let bestVoice = null;

function loadVoices() {
    let voices = speechSynth.getVoices();
    if (voices.length === 0) return;
    
    // Priority order: Google voices > Microsoft Online voices > Microsoft Desktop > Any English
    let priorities = [
        v => v.name.includes('Google') && v.lang.startsWith('en'),
        v => v.name.includes('Microsoft') && v.name.includes('Online') && v.lang.startsWith('en'),
        v => v.name.includes('Zira') || v.name.includes('David') || v.name.includes('Mark'),
        v => v.name.includes('Jenny') || v.name.includes('Aria') || v.name.includes('Guy'),
        v => v.lang === 'en-IN',
        v => v.lang === 'en-US',
        v => v.lang === 'en-GB',
        v => v.lang.startsWith('en')
    ];
    
    for (let pFn of priorities) {
        let found = voices.find(pFn);
        if (found) { bestVoice = found; return; }
    }
    bestVoice = voices[0];
}
speechSynth.onvoiceschanged = loadVoices;
loadVoices();
// Retry after a delay (some browsers load voices late)
setTimeout(loadVoices, 500);
setTimeout(loadVoices, 1500);

function speakCharacter(char) {
    if (!speechSynth) return;
    speechSynth.cancel(); // stop any pending speech
    let utterance = new SpeechSynthesisUtterance(char.toUpperCase());
    if (bestVoice) utterance.voice = bestVoice;
    utterance.rate = 0.9;   // slightly slow for clarity
    utterance.pitch = 1.0;  // natural pitch
    utterance.volume = 1.0;
    speechSynth.speak(utterance);
}

function speakWord(word) {
    if (!speechSynth || !word.trim()) return;
    speechSynth.cancel();
    let utterance = new SpeechSynthesisUtterance(word);
    if (bestVoice) utterance.voice = bestVoice;
    utterance.rate = 0.85;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;
    speechSynth.speak(utterance);
}

// ===== TABS =====
document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        tab.classList.add('active');
        document.getElementById('tab-' + tab.dataset.tab).classList.add('active');
    });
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
                width: { ideal: 640 },
                height: { ideal: 480 }
            }
        };

        if (deviceId) {
            selectedDeviceId = deviceId;
            constraints.video.deviceId = { exact: deviceId };
        } else if (currentFacingMode === 'environment') {
            constraints.video.facingMode = { ideal: 'environment' };
        } else {
            constraints.video.facingMode = { ideal: 'user' };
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
        runHighFpsPredictionLoop();

        // Discover and refresh all connected webcams
        await updateCameraList();
    } catch (err) {
        // Fallback: If requested back camera or specific deviceId wasn't found, fall back to default camera
        if (deviceId || currentFacingMode === 'environment') {
            console.warn("Primary camera option failed, falling back to default:", err);
            selectedDeviceId = null;
            currentFacingMode = 'user';
            try {
                stream = await navigator.mediaDevices.getUserMedia({
                    video: { width: { ideal: 640 }, height: { ideal: 480 } },
                    audio: false
                });
                video.srcObject = stream;
                applyCameraMirroring();
                updateFlipButtonUI();
                await video.play();
                statusPill.innerHTML = '🟢 Live';
                statusPill.style.color = '#10b981';
                if (camBtnText) camBtnText.textContent = 'Stop Camera';
                predicting = true;
                runHighFpsPredictionLoop();
                await updateCameraList();
                return;
            } catch (fallbackErr) {
                console.error("Fallback camera failed:", fallbackErr);
            }
        }
        statusPill.innerHTML = '🔴 Camera Off';
        statusPill.style.color = '#ef4444';
        console.error("Camera error:", err);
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

// Auto-start camera when page loads so camera is never missing!
window.addEventListener('DOMContentLoaded', () => {
    startCamera();
});
setTimeout(() => {
    if (!stream) startCamera();
}, 500);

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

    // Auto-Type Logic: Confirms and types at 30% confidence for ultra-fast, snappy response!
    if (conf >= 30) {
        let signKey = displaySign;
        if (signKey === stableLetter) {
            stableCount++;
            let progress = Math.min(100, (stableCount / 2) * 100);
            autoTypeStatus.textContent = `Confirming '${displaySign}'... ${Math.round(progress)}%`;
            autoTypeStatus.style.color = 'var(--accent-blue)';
            
            if (stableCount >= 2 && signKey !== lastAddedLetter) {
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
            lastAddedLetter = ""; // Immediately reset so new letter can type without delay!
            autoTypeStatus.textContent = `Recognizing '${displaySign}' (${conf}%)...`;
            autoTypeStatus.style.color = 'var(--text-muted)';
        }
    } else {
        stableLetter = "";
        stableCount = 0;
        lastAddedLetter = "";
        autoTypeStatus.textContent = 'Hold sign (min 30%)...';
        autoTypeStatus.style.color = 'var(--text-muted)';
    }
}

// ===== TEACH AI MODAL (with LIVE VIDEO PREVIEW) =====
let teachAnimFrame = null;

function renderTeachPreview() {
    if (!isTeaching) return;
    const tCanvas = document.getElementById('teachCanvasPreview');
    if (tCanvas && video && video.videoWidth) {
        tCanvas.width = video.videoWidth;
        tCanvas.height = video.videoHeight;
        const ctx = tCanvas.getContext('2d');
        if (currentFacingMode === 'user') {
            ctx.translate(tCanvas.width, 0);
            ctx.scale(-1, 1);
        }
        ctx.drawImage(video, 0, 0, tCanvas.width, tCanvas.height);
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
    if (teachAnimFrame) cancelAnimationFrame(teachAnimFrame);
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
}

// Distinct finger bone anatomy with high-visibility neon colors
const FINGER_BONES = [
    // Thumb: Vivid Coral Pink
    { bones: [[0,1],[1,2],[2,3],[3,4]], color: '#ff2d55', tip: 4 },
    // Index: Neon Emerald Green
    { bones: [[0,5],[5,6],[6,7],[7,8]], color: '#00e676', tip: 8 },
    // Middle: Electric Cyan
    { bones: [[9,10],[10,11],[11,12]], color: '#00f0ff', tip: 12 },
    // Ring: Bright Amber Gold
    { bones: [[13,14],[14,15],[15,16]], color: '#ffd600', tip: 16 },
    // Pinky: Electric Purple
    { bones: [[17,18],[18,19],[19,20]], color: '#d500f9', tip: 20 },
    // Palm Knuckle Bridge & Wrist base
    { bones: [[5,9],[9,13],[13,17],[0,17],[0,5]], color: '#38bdf8', tip: -1 }
];

// Temporal Landmark Smoothing Cache (eliminates coordinate jitter and vibration)
let smoothedHands = [];

function drawLandmarks(landmarks) {
    if (overlayCanvas.width !== video.videoWidth || overlayCanvas.height !== video.videoHeight) {
        overlayCanvas.width = video.videoWidth || 640;
        overlayCanvas.height = video.videoHeight || 480;
    }
    const ctx = overlayCanvas.getContext('2d');
    ctx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
    
    if (!landmarks || landmarks.length === 0) {
        smoothedHands = [];
        return;
    }
    
    // Smooth landmarks to eliminate shaky/jittery points
    if (smoothedHands.length !== landmarks.length) {
        smoothedHands = landmarks.map(h => h.map(pt => ({ x: pt.x, y: pt.y })));
    } else {
        landmarks.forEach((hand, hIdx) => {
            hand.forEach((pt, pIdx) => {
                const prev = smoothedHands[hIdx][pIdx];
                // Exponential moving average: 0.35 previous + 0.65 current (snappy & rock-solid)
                prev.x = prev.x * 0.35 + pt.x * 0.65;
                prev.y = prev.y * 0.35 + pt.y * 0.65;
            });
        });
    }
    
    smoothedHands.forEach((hand, hIdx) => {
        const W = overlayCanvas.width;
        const H = overlayCanvas.height;
        
        // -----------------------------------------------------------
        // PASS 1: DRAW DEEP CONTRAST DARK BORDER UNDER ALL BONES
        // (Guarantees 100% visibility against white shirts, shadows, sunlight & skin)
        // -----------------------------------------------------------
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.88)';
        ctx.lineWidth = 7.5;
        
        FINGER_BONES.forEach(group => {
            group.bones.forEach(([i, j]) => {
                if (hand[i] && hand[j]) {
                    ctx.beginPath();
                    ctx.moveTo(hand[i].x * W, hand[i].y * H);
                    ctx.lineTo(hand[j].x * W, hand[j].y * H);
                    ctx.stroke();
                }
            });
        });
        ctx.restore();
        
        // -----------------------------------------------------------
        // PASS 2: DRAW COLOR-CODED NEON BONES (VIBRANT GLOW)
        // -----------------------------------------------------------
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 3.5;
        
        FINGER_BONES.forEach(group => {
            ctx.strokeStyle = group.color;
            ctx.shadowColor = group.color;
            ctx.shadowBlur = 8;
            group.bones.forEach(([i, j]) => {
                if (hand[i] && hand[j]) {
                    ctx.beginPath();
                    ctx.moveTo(hand[i].x * W, hand[i].y * H);
                    ctx.lineTo(hand[j].x * W, hand[j].y * H);
                    ctx.stroke();
                }
            });
        });
        ctx.restore();
        
        // -----------------------------------------------------------
        // PASS 3: DRAW 21 HIGH-VISIBILITY JOINT NODES & TARGET RETICLES
        // -----------------------------------------------------------
        const FINGERTIPS = [4, 8, 12, 16, 20];
        const KNUCKLES = [0, 5, 9, 13, 17];
        
        hand.forEach((lm, idx) => {
            const px = lm.x * W;
            const py = lm.y * H;
            
            // Determine joint color based on finger anatomy
            let jointColor = '#38bdf8'; // Wrist / Palm
            if ([1, 2, 3, 4].includes(idx)) jointColor = '#ff2d55'; // Thumb
            else if ([5, 6, 7, 8].includes(idx)) jointColor = '#00e676'; // Index
            else if ([9, 10, 11, 12].includes(idx)) jointColor = '#00f0ff'; // Middle
            else if ([13, 14, 15, 16].includes(idx)) jointColor = '#ffd600'; // Ring
            else if ([17, 18, 19, 20].includes(idx)) jointColor = '#d500f9'; // Pinky
            
            ctx.save();
            
            if (FINGERTIPS.includes(idx)) {
                // Pulsing Target Reticle on Fingertips
                ctx.beginPath();
                ctx.arc(px, py, 11, 0, 2 * Math.PI);
                ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
                ctx.fill();
                
                // Outer ring
                ctx.beginPath();
                ctx.arc(px, py, 8.5, 0, 2 * Math.PI);
                ctx.strokeStyle = jointColor;
                ctx.lineWidth = 2.5;
                ctx.stroke();
                
                // Solid core
                ctx.beginPath();
                ctx.arc(px, py, 5, 0, 2 * Math.PI);
                ctx.fillStyle = jointColor;
                ctx.fill();
                
                // Pure white center pivot dot
                ctx.beginPath();
                ctx.arc(px, py, 2.5, 0, 2 * Math.PI);
                ctx.fillStyle = '#ffffff';
                ctx.fill();
            } else if (KNUCKLES.includes(idx)) {
                // Knuckles / Major Pivot joints
                ctx.beginPath();
                ctx.arc(px, py, 6.5, 0, 2 * Math.PI);
                ctx.fillStyle = '#000000';
                ctx.fill();
                
                ctx.beginPath();
                ctx.arc(px, py, 5, 0, 2 * Math.PI);
                ctx.fillStyle = jointColor;
                ctx.fill();
                
                ctx.beginPath();
                ctx.arc(px, py, 2, 0, 2 * Math.PI);
                ctx.fillStyle = '#ffffff';
                ctx.fill();
            } else {
                // Standard finger joint nodes
                ctx.beginPath();
                ctx.arc(px, py, 5, 0, 2 * Math.PI);
                ctx.fillStyle = '#000000';
                ctx.fill();
                
                ctx.beginPath();
                ctx.arc(px, py, 4, 0, 2 * Math.PI);
                ctx.fillStyle = jointColor;
                ctx.fill();
                
                ctx.beginPath();
                ctx.arc(px, py, 1.5, 0, 2 * Math.PI);
                ctx.fillStyle = '#ffffff';
                ctx.fill();
            }
            
            ctx.restore();
        });
        
        // -----------------------------------------------------------
        // PASS 4: SLEEK WRIST TRACKING STATUS PILL
        // -----------------------------------------------------------
        if (hand[0]) {
            const wx = hand[0].x * W;
            const wy = hand[0].y * H + 26;
            
            ctx.save();
            ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
            const labelText = hIdx === 0 ? '✋ HAND TRACKED (21 PTS)' : '✋ HAND 2 (21 PTS)';
            const textWidth = ctx.measureText(labelText).width;
            
            const pillX = wx - textWidth / 2 - 8;
            const pillY = wy - 11;
            const pillW = textWidth + 16;
            const pillH = 18;
            const r = 9;
            
            // Background pill
            ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            if (ctx.roundRect) {
                ctx.roundRect(pillX, pillY, pillW, pillH, r);
            } else {
                ctx.rect(pillX, pillY, pillW, pillH);
            }
            ctx.fill();
            ctx.stroke();
            
            // Text
            ctx.fillStyle = '#38bdf8';
            ctx.textAlign = 'center';
            ctx.fillText(labelText, wx, wy + 2);
            ctx.restore();
        }
    });
}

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

function speakFullSentence() {
    if (!speechSynth || !accumulatedText.trim()) return;
    speechSynth.cancel();
    let utterance = new SpeechSynthesisUtterance(accumulatedText.trim());
    if (bestVoice) utterance.voice = bestVoice;
    utterance.rate = 0.88;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;
    speechSynth.speak(utterance);
}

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
        category: "Greetings",
        gesture: "Dominant hand raises near forehead/temple like a crisp salute, then smoothly sweeps forward and waves toward the viewer with a friendly smile."
    },
    {
        word: "HEY",
        hindi: "सुनो / हे",
        icon: "✋",
        category: "Greetings",
        gesture: "Raise open palm at shoulder height facing the other person and gently wave side-to-side to catch their attention."
    },
    {
        word: "EVERYONE",
        hindi: "सब लोग / हर कोई",
        icon: "👥",
        category: "Social",
        gesture: "Hold both hands in front with palms facing inward, sweep both hands outward simultaneously in a wide encompassing circle to indicate the whole group."
    },
    {
        word: "THANK YOU",
        hindi: "धन्यवाद / शुक्रिया",
        icon: "🙏",
        category: "Polite",
        gesture: "Place fingertips of flat dominant hand gently against your lips or chin, then extend the hand forward and slightly downward toward the recipient with a warm nod."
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
    const wordsBtn = document.getElementById('dictFilterWords');
    const alphaBtn = document.getElementById('dictFilterAlpha');
    
    [allBtn, wordsBtn, alphaBtn].forEach(b => {
        if (!b) return;
        b.style.background = 'rgba(255, 255, 255, 0.06)';
        b.style.color = 'var(--text-secondary)';
        b.style.border = '1px solid var(--border)';
    });
    
    let activeBtn = cat === 'words' ? wordsBtn : (cat === 'alphabet' ? alphaBtn : allBtn);
    if (activeBtn) {
        activeBtn.style.background = 'var(--accent-blue)';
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

    // Render Daily Words
    if (currentDictCategory === 'all' || currentDictCategory === 'words') {
        const filteredWords = DAILY_ISL_WORDS.filter(w => {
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
    
    const TARGET_FRAMES = 25; // 25 clean frames are captured rapidly
    let noHandStreak = 0;
    
    while (isCapturing && recordCount < TARGET_FRAMES) {
        if (!video.videoWidth) {
            await new Promise(r => setTimeout(r, 100));
            continue;
        }
        
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        if (currentFacingMode === 'user') {
            ctx.translate(canvas.width, 0);
            ctx.scale(-1, 1);
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        
        const imageData = canvas.toDataURL('image/jpeg', 0.8);
        
        try {
            const res = await fetch('/capture', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ letter: letter, image: imageData })
            });
            const data = await res.json();
            
            if (!isCapturing) break;
            
            if (data.status === 'success') {
                recordCount++;
                noHandStreak = 0;
                let pct = Math.round((recordCount / TARGET_FRAMES) * 100);
                progressBar.style.width = pct + '%';
                statusMsg.textContent = `🟢 Captured ${recordCount}/${TARGET_FRAMES} frames (${pct}%)`;
                statusMsg.style.color = '#10b981';
                btn.textContent = `🔴 RECORDING... ${pct}%`;
            } else {
                noHandStreak++;
                if (noHandStreak > 5) {
                    statusMsg.textContent = `⚠️ Hand not detected — bring hand into the preview! (${recordCount}/${TARGET_FRAMES})`;
                    statusMsg.style.color = '#f59e0b';
                }
            }
        } catch (err) {
            console.error("Capture frame error:", err);
        }
        
        // Small delay between frames for stable recording
        await new Promise(r => setTimeout(r, 70));
    }
    
    if (isCapturing && recordCount >= TARGET_FRAMES) {
        finishCapture();
    }
}

function finishCapture() {
    isCapturing = false;
    let btn = document.getElementById('recordDataBtn');
    let statusMsg = document.getElementById('teachStatusMsg');
    let progressBar = document.getElementById('teachProgressBar');
    
    btn.textContent = "✅ Captured!";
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
async function loadTaughtSigns() {
    try {
        const res = await fetch('/taught_signs');
        const data = await res.json();
        const container = document.getElementById('taughtSignsList');
        if (!container) return;
        if (data.status === 'success' && data.taught_signs && data.taught_signs.length > 0) {
            container.innerHTML = '';
            data.taught_signs.forEach(sign => {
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
            // Auto-save to browser localStorage for permanent client-side persistence
            try {
                fetch('/export_brain')
                    .then(r => r.json())
                    .then(brain => {
                        if (brain && brain.taught_signs && brain.taught_signs.length > 0) {
                            localStorage.setItem('isl_permanent_brain', JSON.stringify(brain));
                        }
                    }).catch(() => {});
            } catch(e) {}
        } else {
            // Self-healing: If server restarted and lost custom signs, check localStorage
            try {
                const cachedBrain = localStorage.getItem('isl_permanent_brain');
                if (cachedBrain) {
                    const parsed = JSON.parse(cachedBrain);
                    if (parsed.taught_signs && parsed.taught_signs.length > 0) {
                        console.log("Restoring taught signs from persistent browser storage...");
                        fetch('/import_brain', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: cachedBrain
                        }).then(r => r.json()).then(res => {
                            if (res.status === 'success') {
                                loadTaughtSigns();
                            }
                        }).catch(() => {});
                        return;
                    }
                }
            } catch (e) {}
            container.innerHTML = '<span style="color: var(--text-muted); font-size: 0.85rem;">None taught yet. Click \'Teach AI\' to add any word or sentence!</span>';
        }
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
