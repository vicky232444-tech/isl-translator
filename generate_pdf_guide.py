"""
Generates the comprehensive PDF guide for ISL Translator Presentation and Viva Questions.
Uses ReportLab with high-fidelity vector styling, custom canvas for page numbering, and clean layouts.
"""

import os
import sys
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
        self.setFont("Helvetica", 8)
        self.setFillColor(colors.HexColor("#64748B"))
        
        # Don't draw header on title cover (Page 1)
        if self._pageNumber > 1:
            self.drawString(54, 755, "AI-Powered Indian Sign Language (ISL) Translator — Presentation & Viva Master Guide")
            self.setStrokeColor(colors.HexColor("#CBD5E1"))
            self.setLineWidth(0.5)
            self.line(54, 747, 558, 747)

        # Footer on all pages
        page_str = f"Page {self._pageNumber} of {page_count}"
        self.drawRightString(558, 35, page_str)
        self.drawString(54, 35, "Final Year Project / Technical Defense Guide | 99.4% Accuracy | 41 Classes")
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
    
    # Custom Palette
    PRIMARY = colors.HexColor("#0F172A")    # Slate 900
    ACCENT_BLUE = colors.HexColor("#1D4ED8")# Blue 700
    TEAL = colors.HexColor("#0D9488")       # Teal 600
    DARK_GRAY = colors.HexColor("#334155")  # Slate 700
    LIGHT_BG = colors.HexColor("#F8FAFC")   # Slate 50
    CARD_BORDER = colors.HexColor("#E2E8F0")# Slate 200
    AMBER = colors.HexColor("#D97706")      # Amber 600
    
    # Typography Styles
    title_style = ParagraphStyle(
        'CoverTitle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=24,
        leading=28,
        textColor=PRIMARY,
        alignment=0,
        spaceAfter=8
    )
    
    subtitle_style = ParagraphStyle(
        'CoverSubtitle',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=12,
        leading=16,
        textColor=ACCENT_BLUE,
        alignment=0,
        spaceAfter=15
    )
    
    h1_style = ParagraphStyle(
        'Heading1_Custom',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=16,
        leading=20,
        textColor=PRIMARY,
        spaceBefore=14,
        spaceAfter=6,
        keepWithNext=True
    )
    
    h2_style = ParagraphStyle(
        'Heading2_Custom',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=12,
        leading=16,
        textColor=ACCENT_BLUE,
        spaceBefore=10,
        spaceAfter=4,
        keepWithNext=True
    )
    
    body_style = ParagraphStyle(
        'Body_Custom',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=9.5,
        leading=13.5,
        textColor=DARK_GRAY,
        spaceAfter=6
    )
    
    body_bold = ParagraphStyle(
        'Body_Bold_Custom',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=9.5,
        leading=13.5,
        textColor=PRIMARY,
        spaceAfter=4
    )
    
    q_style = ParagraphStyle(
        'Question_Style',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=10,
        leading=14,
        textColor=ACCENT_BLUE,
        spaceBefore=8,
        spaceAfter=2,
        keepWithNext=True
    )
    
    ans_style = ParagraphStyle(
        'Answer_Style',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=9,
        leading=13,
        textColor=DARK_GRAY,
        spaceAfter=8
    )
    
    tip_style = ParagraphStyle(
        'Tip_Style',
        parent=styles['Normal'],
        fontName='Helvetica-Oblique',
        fontSize=8.5,
        leading=12,
        textColor=AMBER,
        spaceAfter=6
    )
    
    script_box_style = ParagraphStyle(
        'Script_Box',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=9,
        leading=13,
        textColor=PRIMARY
    )

    story = []

    # ==================== COVER / HEADER ====================
    story.append(Paragraph("AI-Powered Indian Sign Language (ISL) Translator", title_style))
    story.append(Paragraph("Complete Project Presentation Script & Viva Defense Master Guide", subtitle_style))
    story.append(HRFlowable(width="100%", thickness=2, color=ACCENT_BLUE, spaceBefore=0, spaceAfter=12))

    # Meta Quick Info Table
    meta_data = [
        [
            Paragraph("<b>Project Scope:</b> Real-Time Bi-Directional ISL Translation", body_style),
            Paragraph("<b>Dataset Classes:</b> 41 (A-Z Alphabets + 15 Daily Phrases)", body_style)
        ],
        [
            Paragraph("<b>Core Model:</b> Random Forest (84 Features, 42 2D Landmarks)", body_style),
            Paragraph("<b>Overall Accuracy:</b> 99.4% Cross-Validated", body_style)
        ],
        [
            Paragraph("<b>Computer Vision:</b> Google MediaPipe Hands + CLAHE Low-Light", body_style),
            Paragraph("<b>Deployment:</b> Waitress Multi-Threaded WSGI Server / Cloud", body_style)
        ]
    ]
    meta_table = Table(meta_data, colWidths=[250, 254])
    meta_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), LIGHT_BG),
        ('BOX', (0,0), (-1,-1), 1, CARD_BORDER),
        ('INNERGRID', (0,0), (-1,-1), 0.5, CARD_BORDER),
        ('TOPPADDING', (0,0), (-1,-1), 6),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ('LEFTPADDING', (0,0), (-1,-1), 8),
        ('RIGHTPADDING', (0,0), (-1,-1), 8),
    ]))
    story.append(meta_table)
    story.append(Spacer(1, 14))

    # ==================== SECTION 1: PROJECT OVERVIEW ====================
    story.append(Paragraph("1. Executive Summary & Problem Statement", h1_style))
    story.append(Paragraph(
        "<b>The Problem:</b> Over 18 million speech- and hearing-impaired individuals in India use Indian Sign Language (ISL) as their primary mode of communication. Due to an acute shortage of certified interpreters and general public lack of sign fluency, a severe communication barrier persists in healthcare, education, transit, and workplace environments.",
        body_style
    ))
    story.append(Paragraph(
        "<b>Our Solution:</b> A modern, zero-install, browser-accessible AI translation system that operates on standard commodity cameras (smartphones and laptops). The system captures video frames in real time, extracts 3D skeletal hand landmarks using Google MediaPipe, normalizes coordinate scale and wrist orientation (84 invariant features), classifies the pose using an optimized Random Forest classifier with <b>99.4% accuracy across 41 classes</b>, and synthesizes instant spoken audio via the Web Speech API.",
        body_style
    ))
    story.append(Paragraph(
        "<b>Key Innovations:</b> (1) <i>Dual-hand spatial normalization</i> supporting single- and double-handed signs; (2) <i>Adaptive CLAHE equalisation</i> allowing flawless detection in dark/dim rooms; (3) <i>Client-side camera mirroring & orientation switcher</i> for mobile front and back cameras; (4) <i>Interactive Teach Mode</i> allowing real-time personalization without retraining delays.",
        body_style
    ))
    story.append(Spacer(1, 10))

    # ==================== SECTION 2: ARCHITECTURE & PIPELINE ====================
    story.append(Paragraph("2. Technical Pipeline & Architectural Flow", h1_style))
    
    pipeline_data = [
        [Paragraph("<b>Stage</b>", body_bold), Paragraph("<b>Technology</b>", body_bold), Paragraph("<b>Execution & Mathematical Details</b>", body_bold)],
        [
            Paragraph("1. Video Capture", body_style),
            Paragraph("WebRTC getUserMedia", body_style),
            Paragraph("Front/Back camera detection, mirrored selfie mode, adaptive 360p downscaling for 60 FPS real-time throughput.", body_style)
        ],
        [
            Paragraph("2. Preprocessing", body_style),
            Paragraph("OpenCV + CLAHE", body_style),
            Paragraph("Luminance check (mean < 75). If dark, converts BGR to LAB, runs CLAHE (clip=3.0, tile=8x8) on L-channel, reconstructs frame.", body_style)
        ],
        [
            Paragraph("3. Landmark Extr.", body_style),
            Paragraph("Google MediaPipe", body_style),
            Paragraph("Detects 21 3D landmarks per hand (x, y, z). Sorts hands left-to-right to guarantee consistent hand ordering.", body_style)
        ],
        [
            Paragraph("4. Feature Normal.", body_style),
            Paragraph("Geometric Math", body_style),
            Paragraph("Wrist anchor shift: x' = x - x0, y' = y - y0. Scale invariant: divided by max(|x'|, |y'|). Results in 84 normalized features.", body_style)
        ],
        [
            Paragraph("5. Classification", body_style),
            Paragraph("Random Forest (80 trees)", body_style),
            Paragraph("Gini impurity splits on 84 features. Generates top-3 probability vector. Inference time < 1ms on CPU.", body_style)
        ],
        [
            Paragraph("6. Auto-TTS Output", body_style),
            Paragraph("Web Speech API", body_style),
            Paragraph("Stability buffer checks if sign held steady for 10 frames (~1 sec). Auto-appends word and speaks aloud via browser voice.", body_style)
        ]
    ]
    pipeline_table = Table(pipeline_data, colWidths=[90, 110, 304])
    pipeline_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor("#E2E8F0")),
        ('GRID', (0,0), (-1,-1), 0.5, CARD_BORDER),
        ('TOPPADDING', (0,0), (-1,-1), 5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 5),
        ('LEFTPADDING', (0,0), (-1,-1), 6),
        ('RIGHTPADDING', (0,0), (-1,-1), 6),
    ]))
    story.append(pipeline_table)
    story.append(Spacer(1, 14))

    # ==================== SECTION 3: SLIDE-BY-SLIDE PRESENTATION SCRIPT ====================
    story.append(PageBreak())
    story.append(Paragraph("3. Slide-by-Slide Presentation Script (What to Say)", h1_style))
    story.append(Paragraph("Use this structured script to present your project confidently before evaluators, judges, or examiners.", body_style))
    story.append(Spacer(1, 6))

    slides = [
        ("Slide 1: Title & Introduction",
         "Good morning respected professors and jury members. Today, we are presenting our project: 'AI-Powered Indian Sign Language Real-Time Translator and Interactive Educational Suite'. Indian Sign Language is the mother tongue of millions of deaf citizens in India, yet the vast majority of society cannot understand it. Our goal was to bridge this communication gap using cutting-edge computer vision and machine learning on everyday consumer devices without expensive hardware."),
        
        ("Slide 2: Motivation & Problem Statement",
         "There are over 18 million hearing-impaired people in India, but fewer than 300 certified ISL interpreters. In hospitals, banks, police stations, and schools, deaf individuals face severe isolation. Existing research often requires expensive sensor gloves or high-end GPU workstations. Our objective was to create a lightweight, zero-install, cloud-hosted web system that works seamlessly on any ordinary laptop or mobile phone camera."),
        
        ("Slide 3: System Architecture & Workflow",
         "Our architecture consists of four modular layers: First, the Video Layer captures live video from the browser with automatic front/back camera detection and mirroring. Second, the Computer Vision Layer extracts 21 skeletal landmarks per hand using Google MediaPipe. Third, our Normalization Engine converts raw coordinates into scale- and translation-invariant 84-dimensional feature vectors. Fourth, an ensemble Random Forest classifier predicts the exact sign in less than 1 millisecond and triggers speech synthesis."),
         
        ("Slide 4: Feature Engineering & Coordinate Math",
         "A major challenge in sign detection is user distance and hand size. If someone sits closer to the camera, raw pixel coordinates change drastically. To make our model mathematically robust, we developed dual-hand normalization. We translate all 42 hand landmarks relative to the wrist base coordinate (x0, y0), and divide by the maximum coordinate spread. This guarantees that whether a child or an adult signs, or whether they are 2 feet or 6 feet away, the feature numbers remain identical!"),
         
        ("Slide 5: Machine Learning Model & 99.4% Accuracy",
         "We trained our model on an extensive dataset of 41 classes—covering all 26 English alphabets (A-Z) and 15 daily conversational phrases like 'HELLO', 'THANK YOU', 'PLEASE', 'HELP', 'FOOD', and 'WATER'. We chose Random Forest with 80 estimators because hand landmarks represent tabular geometric features where decision trees excel. It achieves a 99.4% cross-validation accuracy, outperforms heavy deep learning models in latency, and executes in under 1 millisecond on standard CPUs without GPU requirements."),
         
        ("Slide 6: Special Features (Adaptive CLAHE, Mobile & Teach Mode)",
         "Our application includes three unique innovations: (1) Adaptive Night Vision: If ambient light drops below threshold, OpenCV CLAHE dynamically boosts hand contrast. (2) Dual Camera Switcher: Seamless switching between front and back cameras on smartphones with auto-orientation. (3) Teach AI Mode: If a user has a unique signing style or custom word, they can record 3 seconds of hand shapes and fine-tune the model instantly right from the browser."),
         
        ("Slide 7: Cloud Deployment & 24/7 Scalability",
         "For deployment, we used the Waitress multi-threaded WSGI server inside a lightweight Docker container on Render Cloud. We engineered a thread-safe singleton MediaPipe architecture with mutex synchronization, capping memory under 200 MB to run smoothly on free-tier 512 MB cloud servers. The platform is accessible 24/7 globally via a secure HTTPS URL."),
         
        ("Slide 8: Live Demonstration & Impact",
         "Now let us demonstrate the live system. As you can see, holding the sign 'HELLO' steady for 1 second automatically prints the text and speaks the word aloud. The skeleton overlay provides instant visual feedback. In conclusion, this project provides a scalable, accessible, and life-changing communication tool for the hearing-impaired community.")
    ]

    for title, script in slides:
        slide_box = [
            [Paragraph(f"<b>{title}</b>", h2_style)],
            [Paragraph(f"<i>Speaker Script:</i> \"{script}\"", script_box_style)]
        ]
        t = Table(slide_box, colWidths=[504])
        t.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), LIGHT_BG),
            ('BOX', (0,0), (-1,-1), 1, CARD_BORDER),
            ('TOPPADDING', (0,0), (-1,-1), 6),
            ('BOTTOMPADDING', (0,0), (-1,-1), 6),
            ('LEFTPADDING', (0,0), (-1,-1), 8),
            ('RIGHTPADDING', (0,0), (-1,-1), 8),
        ]))
        story.append(t)
        story.append(Spacer(1, 8))

    # ==================== SECTION 4: VIVA QUESTIONS & MODEL ANSWERS ====================
    story.append(PageBreak())
    story.append(Paragraph("4. Comprehensive Viva & Technical Defense Q&A", h1_style))
    story.append(Paragraph("Carefully prepared answers for examiner questions, technical deep-dives, and tricky edge cases.", body_style))
    story.append(Spacer(1, 8))

    viva_questions = [
        # ML & AI Category
        ("Q1: Why did you use Random Forest instead of CNN (Convolutional Neural Network)?",
         "CNNs operate directly on raw pixel matrices (e.g., 224x224x3 = 150,528 inputs), making them vulnerable to background clutter, skin tone differences, and lighting shifts, while requiring high GPU compute. By using MediaPipe first, we distill the entire image down into 84 pure geometric landmark coordinates. On tabular geometric coordinate data, Random Forest achieves 99.4% accuracy, trains in seconds, has zero susceptibility to background noise, and runs in under 1 millisecond on any cheap CPU.",
         "Examiner Tip: Emphasize 'Dimensionality Reduction (150,000 pixels down to 84 coordinates)' and 'Zero GPU requirement'."),
         
        ("Q2: How many classes does your model support, and how is the dataset structured?",
         "The model supports 41 distinct classes: all 26 alphabets (A to Z) plus 15 essential daily survival words (hello, thank_you, please, sorry, help, food, water, time, friend, everyone, stop, hey, love, yes, no). The dataset contains balanced landmark samples (~200 per class), stored as 84 normalized coordinates plus the class label.",
         "Examiner Tip: Mention that 15 daily words provide functional communicative utility beyond basic letter-by-letter finger-spelling."),

        ("Q3: What does the 84-dimensional feature vector consist of?",
         "MediaPipe outputs 21 landmarks per hand. For two hands, that is 42 landmarks. Each landmark has two spatial planar coordinates (x and y). Therefore, 42 landmarks * 2 coordinates = 84 continuous floating-point features. If only one hand is visible, the second hand coordinates are filled with 0.0 to maintain consistent vector dimensionality.",
         "Examiner Tip: Be ready to draw the 21 hand landmarks (Wrist=0, Thumb=1-4, Index=5-8, Middle=9-12, Ring=13-16, Pinky=17-20)."),

        ("Q4: How do you achieve Translation and Scale Invariance?",
         "Translation Invariance is achieved by subtracting the wrist coordinate (x0, y0) from every point: x' = x - x0, y' = y - y0. This anchors the wrist at the origin (0,0). Scale Invariance is achieved by finding the maximum absolute coordinate value across all shifted points (max_val = max(|x'|, |y'|)) and dividing all coordinates by this maximum. Thus, regardless of how close or far the user sits from the camera, the normalized hand shape remains identical.",
         "Examiner Tip: This is one of the strongest mathematical highlights of your project. Write the formula clearly if asked on a whiteboard!"),

        ("Q5: How did you evaluate your model's accuracy, and did it overfit?",
         "We evaluated the model using 80-20 train-test splits and 5-fold cross-validation. The Random Forest achieved 99.4% cross-validation accuracy. We prevented overfitting by setting max_depth=25, min_samples_split=2, and ensembling 80 decision trees. Because we classify normalized geometric angles and distances rather than raw pixels, the model generalizes across different users.",
         "Examiner Tip: If asked about metrics, mention Accuracy, Precision, Recall, and Confusion Matrix."),

        # Computer Vision Category
        ("Q6: How does MediaPipe detect hands so quickly compared to OpenPose or YOLO?",
         "MediaPipe uses a two-stage ML pipeline: (1) Palm Detection: A single-shot detector runs once on the full image to locate the palm bounding box. (2) Hand Landmark Model: Once the palm is localized, a lightweight 3D landmark regression model runs only on the cropped hand bounding box. This avoids running full-image inference on every frame, achieving real-time speeds of 30-60 FPS on CPU.",
         "Examiner Tip: Highlight the two-stage pipeline: 'Palm Detector first, Landmark Regressor second'."),

        ("Q7: How does your system perform in poor lighting or dark rooms?",
         "We implemented an adaptive computer vision filter using OpenCV. We calculate the average grayscale luminance of the incoming frame. If the mean brightness drops below 75 (dim room), the system converts the image from BGR to LAB color space, applies CLAHE (Contrast Limited Adaptive Histogram Equalization, clip limit 3.0, tile size 8x8) to the luminance 'L' channel, and merges it back. This enhances hand edges in the dark without adding lag during well-lit conditions.",
         "Examiner Tip: Mention CLAHE specifically; professors appreciate practical computer vision preprocessing."),

        ("Q8: How do you handle front camera mirroring vs back camera orientation?",
         "When using a front selfie camera, users expect mirror reflection (like looking in a mirror). However, an unmirrored back camera or external webcam should not be inverted. In JavaScript, we check currentFacingMode. If 'user' (front camera), we apply CSS scaleX(-1) and horizontally invert the canvas context before sending frames. If 'environment' (back camera), we maintain standard 1:1 orientation.",
         "Examiner Tip: This shows you thought through mobile user experience and hardware edge cases."),

        ("Q9: What happens if a user signs with their left hand instead of their right hand?",
         "Our feature extractor automatically sorts detected hands along the horizontal X-axis. For dual-hand signs, hand #1 is always the left-most hand in frame and hand #2 is the right-most hand. For single-hand signs, because coordinates are normalized relative to that hand's own wrist, orientation differences between dominant hands are largely accommodated. Furthermore, our 'Teach Mode' allows left-handed users to record their specific signs in 3 seconds.",
         "Examiner Tip: Left/right hand dominance is a classic viva question. Mention hand sorting and Teach Mode."),

        # System Architecture & Concurrency Category
        ("Q10: Why did you use Waitress WSGI instead of the standard Flask development server?",
         "The built-in Flask server (`app.run()`) is single-threaded, intended only for local development, and crashes or hangs when multiple concurrent HTTP requests arrive. Waitress is a production-grade, pure-Python multi-threaded WSGI server that buffers requests asynchronously, supports persistent connection pooling, and handles concurrent client connections with 0 lock contention.",
         "Examiner Tip: Never deploy Flask's dev server in production. Waitress or Gunicorn is mandatory."),

        ("Q11: Why did you implement a Mutex Lock on the MediaPipe engine in the cloud?",
         "On cloud platforms like Render Free Tier, RAM is strictly limited to 512 MB. Each MediaPipe Hands instance allocates ~80-100 MB of C++ TensorFlow Lite memory. If 10 worker threads each allocate a separate instance, memory exceeds 800 MB, causing the Linux kernel OOM (Out Of Memory) killer to terminate the container (502 Bad Gateway). We resolved this by creating a thread-safe singleton MediaPipe engine protected by a `threading.Lock()`, keeping total server RAM under 200 MB permanently.",
         "Examiner Tip: This demonstrates real-world software engineering, cloud resource optimization, and thread synchronization."),

        ("Q12: How does the Automatic Typing and Text-to-Speech (TTS) work?",
         "To prevent jitter, the system maintains a 'stability buffer'. When the user holds a sign, the frontend tracks consecutive matching predictions. Once the same sign is recognized steadily for 10 frames (~1 second) with confidence above 60%, the word is committed to the text area. It then invokes the browser's native Web Speech API (`window.speechSynthesis.speak()`) to vocalize the word instantly on the user's phone or laptop speaker.",
         "Examiner Tip: Explain that running TTS client-side eliminates audio latency and avoids server audio driver crashes on headless Linux."),

        ("Q13: How does the 'Teach Mode' work without taking down the server?",
         "When a user opens 'Teach AI', the frontend captures 3 seconds of webcam frames (~30 frames) showing their custom hand pose. The `/capture` endpoint normalizes the landmarks and appends them to `landmarks_dataset.csv`. When 'Retrain' is clicked, the `/retrain` endpoint balances the dataset (capping samples per class to prevent skew), fits the Random Forest in under 2 seconds, updates `landmark_model.pkl` on disk, and reloads the model in memory with zero server downtime.",
         "Examiner Tip: Emphasize 'Online incremental learning' and 'Zero downtime model hot-reloading'."),

        ("Q14: What is the end-to-end latency of the system?",
         "End-to-end latency from camera capture to screen translation is approximately 40 to 70 milliseconds: Camera grab and 360p downscale takes ~5ms; Network transfer over HTTP takes ~20ms; MediaPipe landmark extraction takes ~15ms; Random Forest classification takes <1ms; Frontend canvas overlay rendering takes ~4ms. This allows a responsive 15-20 FPS experience.",
         "Examiner Tip: Breaking down the latency budget shows mastery of full-stack performance profiling."),

        ("Q15: What are the current limitations of this project, and what is your future scope?",
         "Current limitations: (1) The system primarily classifies static signs rather than continuous temporal video sequences (e.g. moving gestures). (2) Severe occlusion (one hand completely hiding the other) can degrade landmark visibility. Future Scope: (1) Integrating LSTM or Temporal Convolutional Networks (TCN) to support dynamic sign sentences with continuous grammar. (2) Expanding the dataset from 41 classes to over 1,000 ISL vocabulary words. (3) Packaging the model into ONNX/TensorFlow.js to run 100% offline inside mobile apps.",
         "Examiner Tip: Acknowledging limitations proactively and outlining a concrete future roadmap earns top marks from examiners.")
    ]

    for q, ans, tip in viva_questions:
        q_item = [
            [Paragraph(f"<b>{q}</b>", q_style)],
            [Paragraph(ans, ans_style)],
            [Paragraph(f"💡 <b>Examiner Strategy:</b> {tip}", tip_style)]
        ]
        t = Table(q_item, colWidths=[504])
        t.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), colors.HexColor("#FFFFFF")),
            ('BOX', (0,0), (-1,-1), 0.5, CARD_BORDER),
            ('LINELEFT', (0,0), (0,-1), 3, ACCENT_BLUE),
            ('TOPPADDING', (0,0), (-1,-1), 5),
            ('BOTTOMPADDING', (0,0), (-1,-1), 5),
            ('LEFTPADDING', (0,0), (-1,-1), 8),
            ('RIGHTPADDING', (0,0), (-1,-1), 8),
        ]))
        story.append(t)
        story.append(Spacer(1, 6))

    # Build PDF with custom NumberedCanvas
    doc.build(story, canvasmaker=NumberedCanvas)
    print(f"PDF successfully built: {filename}")

if __name__ == '__main__':
    target_path = r"C:\nexoraproject\ISL_Presentation_and_Viva_Guide.pdf"
    build_pdf(target_path)
    
    # Also copy to OneDrive Desktop for 1-click access
    desktop_path = r"C:\Users\manoj\OneDrive\Desktop\ISL_Presentation_and_Viva_Guide.pdf"
    try:
        import shutil
        shutil.copyfile(target_path, desktop_path)
        print(f"Copied to Desktop: {desktop_path}")
    except Exception as e:
        print(f"Could not copy to Desktop: {e}")
