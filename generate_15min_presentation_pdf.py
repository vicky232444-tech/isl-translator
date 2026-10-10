"""
Generates the comprehensive 15-Minute Presentation & Viva Defense Guide PDF.
Tailored specifically for classroom presentation before teachers, professors, and peers.
Includes strict timing milestones, exact spoken scripts, live demo protocol, and 20 viva Q&As.
"""

import os
import sys
import shutil
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether, HRFlowable
)
from reportlab.pdfgen import canvas

class NumberedCanvas(canvas.Canvas):
    def __init__(self, *args, **kwargs):
        super(NumberedCanvas, self).__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_header_footer(num_pages)
            super(NumberedCanvas, self).showPage()
        super(NumberedCanvas, self).save()

    def draw_header_footer(self, page_count):
        self.saveState()
        self.setFont("Helvetica-Bold", 8)
        self.setFillColor(colors.HexColor("#475569"))
        
        # Don't draw header on title cover (Page 1)
        if self._pageNumber > 1:
            self.drawString(54, 755, "ISL AI TRANSLATOR — 15-MINUTE CLASSROOM & TEACHER PRESENTATION MASTER GUIDE")
            self.setStrokeColor(colors.HexColor("#CBD5E1"))
            self.setLineWidth(0.5)
            self.line(54, 747, 558, 747)

        # Footer on all pages
        self.setFont("Helvetica", 8)
        page_str = f"Page {self._pageNumber} of {page_count}"
        self.drawRightString(558, 35, page_str)
        self.drawString(54, 35, "Final Year Technical Presentation | 15-Minute Structured Defense | 99.4% Accuracy")
        self.setStrokeColor(colors.HexColor("#CBD5E1"))
        self.setLineWidth(0.5)
        self.line(54, 47, 558, 47)
        self.restoreState()

def build_pdf(filename):
    doc = SimpleDocTemplate(
        filename,
        pagesize=letter,
        leftMargin=54,
        rightMargin=54,
        topMargin=54,
        bottomMargin=54
    )
    
    styles = getSampleStyleSheet()
    
    # Palette
    PRIMARY = colors.HexColor("#0F172A")    # Slate 900
    ACCENT_BLUE = colors.HexColor("#1D4ED8")# Blue 700
    TEAL = colors.HexColor("#0D9488")       # Teal 600
    DARK_GRAY = colors.HexColor("#334155")  # Slate 700
    LIGHT_BG = colors.HexColor("#F8FAFC")   # Slate 50
    CARD_BORDER = colors.HexColor("#E2E8F0")# Slate 200
    AMBER = colors.HexColor("#B45309")      # Amber 700
    GREEN = colors.HexColor("#047857")      # Emerald 700
    
    # Typography Styles
    title_style = ParagraphStyle(
        'CoverTitle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=22,
        leading=26,
        textColor=PRIMARY,
        spaceAfter=6
    )
    
    subtitle_style = ParagraphStyle(
        'CoverSubtitle',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=11,
        leading=15,
        textColor=ACCENT_BLUE,
        spaceAfter=12
    )
    
    h1_style = ParagraphStyle(
        'Heading1_Custom',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=15,
        leading=19,
        textColor=PRIMARY,
        spaceBefore=14,
        spaceAfter=6,
        keepWithNext=True
    )
    
    h2_style = ParagraphStyle(
        'Heading2_Custom',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=11.5,
        leading=15.5,
        textColor=ACCENT_BLUE,
        spaceBefore=8,
        spaceAfter=4,
        keepWithNext=True
    )
    
    time_badge_style = ParagraphStyle(
        'Time_Badge',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=9,
        leading=12,
        textColor=GREEN
    )
    
    body_style = ParagraphStyle(
        'Body_Custom',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=9,
        leading=13,
        textColor=DARK_GRAY,
        spaceAfter=5
    )
    
    body_bold = ParagraphStyle(
        'Body_Bold_Custom',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=9,
        leading=13,
        textColor=PRIMARY
    )
    
    spoken_style = ParagraphStyle(
        'Spoken_Style',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8.8,
        leading=12.8,
        textColor=PRIMARY
    )
    
    q_style = ParagraphStyle(
        'Question_Style',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=9.5,
        leading=13.5,
        textColor=ACCENT_BLUE,
        spaceBefore=6,
        spaceAfter=2,
        keepWithNext=True
    )
    
    ans_style = ParagraphStyle(
        'Answer_Style',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8.8,
        leading=12.5,
        textColor=DARK_GRAY,
        spaceAfter=6
    )
    
    tip_style = ParagraphStyle(
        'Tip_Style',
        parent=styles['Normal'],
        fontName='Helvetica-Oblique',
        fontSize=8.2,
        leading=11.5,
        textColor=AMBER,
        spaceAfter=4
    )

    story = []

    # ==================== COVER / HEADER ====================
    story.append(Paragraph("15-Minute Classroom Presentation & Teacher Defense Guide", title_style))
    story.append(Paragraph("AI-Powered Indian Sign Language (ISL) Real-Time Translator Suite | Major Project Defense", subtitle_style))
    story.append(HRFlowable(width="100%", thickness=2, color=ACCENT_BLUE, spaceBefore=0, spaceAfter=10))

    # Master Timing Breakdown Table
    schedule_data = [
        [Paragraph("<b>Time Interval</b>", body_bold), Paragraph("<b>Presentation Phase</b>", body_bold), Paragraph("<b>Core Objective & Teacher Focus</b>", body_bold)],
        [
            Paragraph("<b>00:00 - 02:00</b><br/>(2 Mins)", time_badge_style),
            Paragraph("Phase 1: Hook & Problem Statement", body_bold),
            Paragraph("Introduce team, state 18M deaf population crisis, 300 interpreter shortage, and failure of Rs 50k hardware sensor gloves.", body_style)
        ],
        [
            Paragraph("<b>02:00 - 04:30</b><br/>(2.5 Mins)", time_badge_style),
            Paragraph("Phase 2: Technical Architecture", body_bold),
            Paragraph("Explain the 4-layer pipeline: WebRTC capture -> MediaPipe 42 landmarks -> Math Normalization -> Random Forest.", body_style)
        ],
        [
            Paragraph("<b>04:30 - 07:00</b><br/>(2.5 Mins)", time_badge_style),
            Paragraph("Phase 3: Mathematical Normalization", body_bold),
            Paragraph("Explain Dual Invariance: Wrist offset x - x0 (position) and max-span divisor (scale/distance). Generates 84 invariant numbers.", body_style)
        ],
        [
            Paragraph("<b>07:00 - 11:00</b><br/>(4 Mins)", time_badge_style),
            Paragraph("Phase 4: LIVE WORKING DEMO", body_bold),
            Paragraph("<b>The Star of the Presentation!</b> Show real-time skeleton tracking, single-hand letters, dual-hand words (FOOD/WATER), audio TTS, and live Teach Mode.", body_style)
        ],
        [
            Paragraph("<b>11:00 - 13:00</b><br/>(2 Mins)", time_badge_style),
            Paragraph("Phase 5: ML Metrics & CNN Comparison", body_bold),
            Paragraph("Explain 99.4% cross-validation accuracy on 41 classes and justify Random Forest over CNN (100x faster, no GPU, zero background noise).", body_style)
        ],
        [
            Paragraph("<b>13:00 - 15:00</b><br/>(2 Mins)", time_badge_style),
            Paragraph("Phase 6: Cloud Scaling, Future & Wrap-Up", body_bold),
            Paragraph("Explain Waitress multi-threading, 512MB RAM mutex optimization, future Bi-LSTM sentence grammar, and final concluding statement.", body_style)
        ]
    ]
    t_sched = Table(schedule_data, colWidths=[80, 160, 264])
    t_sched.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor("#E2E8F0")),
        ('GRID', (0,0), (-1,-1), 0.5, CARD_BORDER),
        ('TOPPADDING', (0,0), (-1,-1), 4),
        ('BOTTOMPADDING', (0,0), (-1,-1), 4),
        ('LEFTPADDING', (0,0), (-1,-1), 6),
        ('RIGHTPADDING', (0,0), (-1,-1), 6),
    ]))
    story.append(t_sched)
    story.append(Spacer(1, 10))

    # ==================== SECTION 1: DETAILED 15-MIN PRESENTATION SCRIPT ====================
    story.append(Paragraph("1. Minute-by-Minute Spoken Script (Exact Words to Speak)", h1_style))
    story.append(Paragraph("Speak with clear pronunciation, steady pace, and active eye contact with both your teacher and the classroom.", body_style))
    story.append(Spacer(1, 4))

    minutes_script = [
        ("Minute 00:00 – 02:00 | Phase 1: The Powerful Opening & Problem Statement",
         "Slide 1 & 2: Project Title & Ground Reality",
         "\"Good morning respected teacher and dear classmates. Today, we are proud to present our major project: 'AI-Powered Indian Sign Language Real-Time Translator and Interactive Educational Suite'.\n\n"
         "Let us begin with a critical ground reality: India is home to over 18 million speech and hearing-impaired citizens. For them, Indian Sign Language (ISL) is not just a language—it is their primary window to the world. Yet, in our entire country, there are fewer than 300 certified sign language interpreters! In hospitals during medical emergencies, at police stations, banks, railway counters, and university classrooms, deaf individuals experience total communication isolation.\n\n"
         "Existing academic solutions often require ₹50,000 sensor gloves or bulky GPU servers that are impossible for daily public use. Our objective was clear: Create a zero-cost, zero-sensor, browser-accessible software system that operates on any ordinary smartphone or laptop camera, converting sign language into real-time English text and spoken audio.\"",
         "Tip: Look directly at the teacher during the '18 million population vs 300 interpreters' statistic. It instantly establishes real-world urgency."),

        ("Minute 02:00 – 04:30 | Phase 2: Technical Architecture & The 4-Layer Pipeline",
         "Slide 3: End-to-End Architectural Flow",
         "\"To achieve instantaneous translation on low-power hardware, we engineered a 4-layer technical architecture:\n\n"
         "1. Capture Layer: Using WebRTC getUserMedia, video is captured at 360p resolution. We implement automatic device switching and CSS selfie mirroring so mobile front cameras reflect gestures naturally.\n"
         "2. Computer Vision Layer: Frames are routed to Google MediaPipe Hands, which detects 21 skeletal 3D joints per hand—yielding 42 points for two hands. Hands are sorted left-to-right along the X-axis for consistent dual-hand sign identification.\n"
         "3. Feature Normalization Layer: Raw coordinates are transformed through our custom mathematical normalization algorithm, producing an 84-dimensional scale- and position-invariant feature vector.\n"
         "4. ML & Synthesis Layer: An ensemble Random Forest classifier predicts the exact sign in less than 1 millisecond. Once held steady for 1 second, our stability buffer triggers the Web Speech API to speak the word aloud.\"",
         "Tip: Point to the architectural diagram on screen as you mention each layer in sequence."),

        ("Minute 04:30 – 07:00 | Phase 3: Mathematical Normalization (The Deep Technical Core)",
         "Slide 4: Translation & Scale Invariance Formulas",
         "\"Now, let us examine the mathematical breakthrough that enables our system's high accuracy. In traditional computer vision, if a person sits closer to the camera, raw pixel values surge, causing the model to misclassify. To make our AI mathematically invariant to distance and position, we developed Dual Spatial Normalization:\n\n"
         "First, Translation Invariance (Wrist Shift): For every hand landmark (x_i, y_i), we subtract the base wrist coordinate (x_0, y_0):\n"
         "   x'_i = x_i - x_0 ,  y'_i = y_i - y_0\n"
         "This anchors the wrist at the origin (0, 0). Whether the user signs in the top-left or bottom-right corner of the video frame, the relative hand geometry is identical.\n\n"
         "Second, Scale Invariance (Span Normalization): We compute the maximum absolute spatial spread across all shifted points: S = max(|x'_i|, |y'_i|). We then divide all coordinates by S:\n"
         "   x_norm = x'_i / S ,  y_norm = y'_i / S\n"
         "This maps all 42 points into a standardized bounded coordinate space [-1.0, 1.0]. Whether a 7-year-old child signs or an adult signs, or whether the user is 2 feet or 6 feet away, the resulting 84 features are identical!\"",
         "Tip: Write the formula 'x_norm = (x - x_wrist) / max_span' on the whiteboard or point to it on the slide. Evaluators award maximum marks for explicit mathematical formulations."),

        ("Minute 07:00 – 11:00 | Phase 4: THE LIVE DEMONSTRATION (The Presentation Climax)",
         "Live Application on Screen (http://localhost:5000)",
         "\"Now, respected teacher, let us transition to the live working system running right here on our machine.\n\n"
         "• Step 1 (Camera & Skeleton Tracking): As you can see, when we click 'Start Camera', the video feed begins immediately. Notice the green skeletal mesh overlay—it tracks all 21 joints of each hand in real-time at 20+ FPS with zero perceptible lag.\n\n"
         "• Step 2 (Single-Hand Sign & Audio Synthesis): Let me demonstrate the sign for 'HELLO' (or letter 'A'). Notice how the system displays the letter, confidence score (98%), and top-3 predictions. When I hold it steady for 1 second—listen! [Wait for laptop speaker to vocalize 'HELLO']. The stability buffer committed the word and the Web Speech API spoke it aloud!\n\n"
         "• Step 3 (Dual-Handed Words): Now let us show a complex two-handed sign, such as 'FOOD' or 'WATER'. Both hands are tracked simultaneously, coordinates are sorted horizontally, and the system distinguishes between both hands flawlessly.\n\n"
         "• Step 4 (Teach AI Mode - Online Retraining): What if a user has a distinct personal signing style? Let us open 'Teach AI'. I will type 'PEACE', record a custom gesture for 3 seconds (~30 frames), and click 'Retrain'. Notice: In less than 2 seconds, the Random Forest model updates on disk, reloads in memory, and the AI now recognizes this new sign live with zero server downtime!\"",
         "Tip: Ensure laptop volume is at 100% so the teacher and entire classroom clearly hear the spoken audio."),

        ("Minute 11:00 – 13:00 | Phase 5: Machine Learning Evaluation & CNN Justification",
         "Slide 5: 99.4% Accuracy & Model Selection",
         "\"A question evaluators frequently ask is: 'Why did you use Random Forest instead of Deep Learning or Convolutional Neural Networks (CNNs)?'\n\n"
         "Here is our core engineering justification: A standard CNN processes raw image matrices of 224x224x3 pixels—that is 150,528 raw input features! Raw pixels are easily confused by classroom background posters, clothing color, wall shadows, and diverse skin complexions, while requiring high-end GPUs and drawing heavy wattage.\n\n"
         "By introducing Google MediaPipe as an upstream geometric filter, we compress the entire 150,000-pixel frame down to 84 pure structural coordinates. On structured geometric coordinate data, Random Forest with 80 decision trees achieves 99.4% cross-validation accuracy across 41 classes (A-Z + 15 daily words), executes in under 1 millisecond on low-power CPUs without any GPU, and retrains in under 2 seconds for our online Teach Mode!\"",
         "Tip: Use the phrase 'Extreme Dimensionality Reduction (150,000 pixels down to 84 geometric coordinates)'. It sounds highly scholarly."),

        ("Minute 13:00 – 15:00 | Phase 6: Cloud Scaling, Limitations, Future Work & Conclusion",
         "Slide 6 & 7: Production Architecture & Future Scope",
         "\"Finally, let us review our production deployment and roadmap:\n\n"
         "• Cloud Stability & Concurrency: To host the application 24/7 on Render cloud within free-tier 512 MB RAM constraints, we implemented a thread-safe singleton MediaPipe engine protected by a Python mutex lock, powered by the multi-threaded Waitress WSGI server. This caps total memory consumption under 200 MB permanently, eliminating Out-Of-Memory crashes.\n\n"
         "• Engineering Limitations: Currently, our model focuses on static spatial hand poses. Moving dynamic gestures (like waving circular hands) require temporal tracking.\n\n"
         "• Future Roadmap: We plan to integrate Bi-directional LSTMs or Temporal Convolutional Networks (TCN) to support continuous dynamic sentences with ISL grammar, expand the vocabulary to 1,000+ words, and deploy as an offline mobile app via ONNX Runtime.\n\n"
         "• Conclusion: Our project proves that assistive technology does not require expensive sensors or supercomputers. With intelligent feature engineering, an ordinary smartphone can become an instant, empowering voice for the deaf community. Thank you, and we welcome your questions!\"",
         "Tip: End with a warm, confident smile and step back slightly to signal readiness for teacher Q&A.")
    ]

    for title, subtitle, speech, tip in minutes_script:
        box_data = [
            [Paragraph(f"<b>{title}</b>", h2_style)],
            [Paragraph(f"<b>Slide Focus:</b> {subtitle}", body_bold)],
            [Paragraph(speech.replace('\n', '<br/>'), spoken_style)],
            [Paragraph(f"💡 <b>Presentation Strategy:</b> {tip}", tip_style)]
        ]
        t_box = Table(box_data, colWidths=[504])
        t_box.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), LIGHT_BG),
            ('BOX', (0,0), (-1,-1), 1, CARD_BORDER),
            ('LINELEFT', (0,0), (0,-1), 3.5, ACCENT_BLUE),
            ('TOPPADDING', (0,0), (-1,-1), 5),
            ('BOTTOMPADDING', (0,0), (-1,-1), 5),
            ('LEFTPADDING', (0,0), (-1,-1), 8),
            ('RIGHTPADDING', (0,0), (-1,-1), 8),
        ]))
        story.append(t_box)
        story.append(Spacer(1, 8))

    # ==================== SECTION 2: TOP 20 TEACHER VIVA QUESTIONS ====================
    story.append(PageBreak())
    story.append(Paragraph("2. Top 20 Teacher & Examiner Viva Cross-Examination Questions", h1_style))
    story.append(Paragraph("Direct, technically rigorous model answers prepared for tough examiner cross-questioning.", body_style))
    story.append(Spacer(1, 6))

    viva_qas = [
        ("Q1: What is the exact mathematical dimension of your feature vector and why?",
         "The feature vector has exactly 84 dimensions. MediaPipe detects 21 3D landmarks per hand. For two hands, that is 42 points. Each point contributes 2 planar normalized coordinates (x and y): 42 * 2 = 84 features. If only one hand is visible, the second hand is zero-padded to maintain a static vector size.",
         "Draw the 21 landmarks on a sheet if requested: Wrist (0), Thumb (1-4), Index (5-8), Middle (9-12), Ring (13-16), Pinky (17-20)."),

        ("Q2: How does your model handle scale invariance when users sit at different distances?",
         "After shifting all points relative to the wrist origin (x - x_wrist, y - y_wrist), we compute S = max(|x'|, |y'|) across all shifted coordinates and divide every coordinate by S. This scales the hand bounding box into a standard [-1.0, 1.0] interval regardless of physical distance from the webcam.",
         "Examiner tip: Emphasize that dividing by the max coordinate span eliminates the effect of zoom or camera focal length."),

        ("Q3: Why Random Forest over Deep Neural Networks (CNNs)?",
         "1. Input Dimensionality: CNNs take 150,000 raw pixels, capturing background noise and skin tones. MediaPipe abstracts the image into 84 structural coordinates.\n2. Latency & Hardware: Random Forest infers in <1ms on cheap dual-core CPUs with zero GPU requirements.\n3. Retraining Speed: Random Forest trains in 1.5 seconds, making online 'Teach Mode' possible directly in the browser.",
         "Examiner tip: Mention 'Decoupling computer vision from classifier training'."),

        ("Q4: What hyperparameters did you choose for your Random Forest and why?",
         "We set n_estimators=80 (ensemble of 80 trees for low variance), max_depth=25 (to prevent deep overfitting), min_samples_split=2, and criterion='gini'. This balance achieved 99.4% accuracy with under 3 MB model file size on disk.",
         "Examiner tip: Mention that 80 trees give the optimal trade-off between inference speed (<1ms) and classification accuracy."),

        ("Q5: What is Gini Impurity, and how does your tree select split features?",
         "Gini Impurity measures the frequency with which a randomly chosen element from the set would be incorrectly labeled. The formula is I_G = 1 - sum(p_i^2). At each decision node, the tree evaluates random subsets of the 84 features to find the split threshold that maximizes Gini Impurity reduction (Information Gain).",
         "Examiner tip: Be ready to write the formula I_G = 1 - sum(p_i^2) on the board."),

        ("Q6: How did you evaluate the model and verify it isn't overfitting?",
         "We used an 80-20 stratified train-test split combined with 5-fold cross-validation across 8,200+ samples spanning 41 classes. Training accuracy was 99.8% and validation accuracy was 99.4%, confirming that the geometric coordinate abstraction generalizes without memorizing background pixels.",
         "Examiner tip: Highlight that because background pixels are excluded, overfitting to room aesthetics is mathematically impossible."),

        ("Q7: How does MediaPipe detect landmarks in real time on a CPU without lagging?",
         "MediaPipe uses a two-stage pipeline: (1) Palm Detection: An SSD single-shot detector runs once to identify the palm bounding box. (2) Landmark Regression: A lightweight 3D landmark regression model runs only on the cropped hand box. For subsequent frames, it tracks bounding regions from prior landmarks, skipping the expensive full-image palm detector.",
         "Examiner tip: Use the keywords 'Single-Shot Detector' and 'Landmark Regression Network'."),

        ("Q8: How does your system perform in dim or dark lighting conditions?",
         "We implemented an adaptive OpenCV CLAHE (Contrast Limited Adaptive Histogram Equalization) pipeline. If average frame luminance drops below 75, the frame is converted to LAB color space, CLAHE (clip limit 3.0, tile 8x8) is applied to the L-channel to boost contrast, and reconstructed. This reveals hand contours in dim lighting without lagging well-lit frames.",
         "Examiner tip: Explain that applying CLAHE to LAB's L-channel preserves color balance while boosting structural luminance."),

        ("Q9: How do you differentiate between single-hand and dual-hand signs?",
         "MediaPipe detects max_num_hands=2. We sort detected hands horizontally along the X-axis: Hand 1 is left-most, Hand 2 is right-most. For single-hand signs, Hand 2 coordinates are padded with 0.0. The Random Forest learns that when Hand 2 features are 0.0, the sign belongs to single-handed alphabet classes.",
         "Examiner tip: Horizontal X-axis sorting ensures consistent hand ordering regardless of which hand entered the frame first."),

        ("Q10: What happens if a user signs with their left hand instead of their right hand?",
         "Because coordinates are normalized relative to that hand's own wrist origin, individual hand geometry is preserved. Furthermore, our 'Teach Mode' enables left-handed users to record their specific sign variations in 3 seconds, fine-tuning the model to recognize both handedness variations.",
         "Examiner tip: Demonstrate Teach Mode if the teacher asks to see left-handed recognition."),

        ("Q11: Why did you use Waitress WSGI instead of Flask's built-in development server?",
         "Flask's default server (`app.run()`) is single-threaded, intended only for local testing, and drops socket connections under rapid frame streaming. Waitress is a production-grade multi-threaded WSGI server that buffers HTTP payloads asynchronously and sustains continuous webcam frame throughput with zero lock contention.",
         "Examiner tip: Stating that Flask's dev server is unsafe for production proves professional software engineering standards."),

        ("Q12: Why was a Mutex Lock implemented for MediaPipe in the cloud environment?",
         "On Render free tier, RAM is capped at 512 MB. Each MediaPipe instance allocates ~80-100 MB of C++ TensorFlow Lite memory. If 10 worker threads each allocate an instance, memory exceeds 800 MB, triggering the Linux kernel OOM killer (502 Bad Gateway). We resolved this by building a thread-safe singleton MediaPipe engine guarded by a Python `threading.Lock()`, capping memory under 200 MB permanently.",
         "Examiner tip: This shows deep systems-level knowledge of memory constraints, concurrency, and cloud architectures."),

        ("Q13: How does your Text-to-Speech (TTS) feature operate without audio lag?",
         "Audio synthesis runs client-side in the user's browser using the native Web Speech API (`window.speechSynthesis.speak()`). Running TTS in the browser guarantees zero network latency, uses zero server CPU, and avoids headless Linux cloud server crashes where audio drivers like ALSA/espeak are absent.",
         "Examiner tip: Explain that client-side audio offloading is both faster and more reliable than server-side audio generation."),

        ("Q14: How does the Automatic Typing stability buffer work?",
         "To prevent flickering when hands transition between signs, the client maintains a consecutive prediction buffer. A word is only committed to text when the exact same sign is detected with >= 60% confidence across 10 consecutive frames (~1 second).",
         "Examiner tip: This demonstrates practical User Experience (UX) engineering."),

        ("Q15: How does the 'Teach Mode' retrain the model on the fly?",
         "When the user records 3 seconds (~30 frames), the `/capture` endpoint appends normalized landmarks to `landmarks_dataset.csv`. The `/retrain` endpoint caps classes at 250 samples to maintain balance, fits the Random Forest in ~1.5s, dumps the new pickle file, and hot-swaps the model in memory with zero server downtime.",
         "Examiner tip: Emphasize 'Online Incremental Learning with Zero Server Downtime'."),

        ("Q16: What is the end-to-end latency budget of the system?",
         "Total latency is ~50ms: WebRTC frame capture & downscale (~5ms) + HTTP transfer (~20ms) + MediaPipe landmark extraction (~15ms) + Random Forest classification (<1ms) + Canvas overlay rendering (~4ms). This supports 20 FPS real-time translation.",
         "Examiner tip: Breaking down latency by milliseconds shows thorough performance profiling."),

        ("Q17: What are the current limitations of your system?",
         "1. Static vs Dynamic: The model classifies static hand shapes rather than continuous moving gestures (e.g., circular waves).\n2. Occlusion: When one hand completely covers the other, landmark tracking for the hidden hand degrades.\n3. Facial Expressions: Certain ISL emotions expressed through eyebrows/mouth are not currently tracked.",
         "Examiner tip: Confidently acknowledging limitations demonstrates scientific honesty."),

        ("Q18: How would you extend this project to continuous ISL sentence translation?",
         "By capturing temporal windows of 30-60 consecutive frames and passing them into a Bi-directional LSTM or Temporal Convolutional Network (TCN) with CTC (Connectionist Temporal Classification) loss to transcribe full grammatically structured ISL sentences.",
         "Examiner tip: Mention 'Temporal sequence modeling with LSTM and CTC loss'."),

        ("Q19: How does Indian Sign Language (ISL) differ from American Sign Language (ASL)?",
         "ASL predominantly uses single-handed finger-spelling, whereas Indian Sign Language (ISL) heavily utilizes two-handed gestures and culturally distinct contextual signs. Our dual-hand 42-landmark architecture was specifically engineered to respect ISL's dual-hand linguistic structure.",
         "Examiner tip: This demonstrates genuine domain knowledge of Indian Sign Language."),

        ("Q20: What is the real-world social impact and business viability of your project?",
         "Our system can be deployed as an accessibility kiosk at public service counters—railway ticket booths, banking desks, hospital triage, and police stations. It runs on low-cost hardware with zero installation, providing autonomous communication for India's 18 million deaf citizens.",
         "Examiner tip: Conclude with a strong statement on accessibility and inclusion.")
    ]

    for q, ans, tip in viva_qas:
        q_item = [
            [Paragraph(f"<b>{q}</b>", q_style)],
            [Paragraph(ans.replace('\n', '<br/>'), ans_style)],
            [Paragraph(f"💡 <b>Examiner Strategy:</b> {tip}", tip_style)]
        ]
        t_q = Table(q_item, colWidths=[504])
        t_q.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), colors.HexColor("#FFFFFF")),
            ('BOX', (0,0), (-1,-1), 0.5, CARD_BORDER),
            ('LINELEFT', (0,0), (0,-1), 3, ACCENT_BLUE),
            ('TOPPADDING', (0,0), (-1,-1), 4),
            ('BOTTOMPADDING', (0,0), (-1,-1), 4),
            ('LEFTPADDING', (0,0), (-1,-1), 8),
            ('RIGHTPADDING', (0,0), (-1,-1), 8),
        ]))
        story.append(t_q)
        story.append(Spacer(1, 6))

    doc.build(story, canvasmaker=NumberedCanvas)
    print(f"15-Minute Presentation PDF generated: {filename}")

if __name__ == '__main__':
    target = r"C:\nexoraproject\ISL_15Min_Presentation_and_Viva_Guide.pdf"
    build_pdf(target)
    
    desktop_target = r"C:\Users\manoj\OneDrive\Desktop\ISL_15Min_Presentation_and_Viva_Guide.pdf"
    try:
        shutil.copyfile(target, desktop_target)
        print(f"Copied to Desktop: {desktop_target}")
    except Exception as e:
        print(f"Error copying to Desktop: {e}")
