import os
import shutil
import pptx
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN
from pptx.enum.shapes import MSO_SHAPE

def create_presentation():
    # Source master template from PPT Sample.pptx
    template_path = 'PPT Sample.pptx'
    output_path = 'ISL_Translator_Presentation.pptx'
    final_copy_path = 'ISL_Translator_Final_Presentation.pptx'
    desktop_copy_path = r'C:\Users\manoj\OneDrive\Desktop\ISL_Translator_Final_Presentation.pptx'

    prs = pptx.Presentation(template_path)
    slides = prs.slides

    # Colors
    NAVY = RGBColor(15, 23, 42)
    BLUE = RGBColor(37, 99, 235)
    DARK_GRAY = RGBColor(51, 65, 85)
    LIGHT_GRAY = RGBColor(100, 116, 139)
    WHITE = RGBColor(255, 255, 255)
    TABLE_HEADER_BG = RGBColor(30, 58, 138)
    TABLE_ROW_ALT = RGBColor(241, 245, 249)
    TABLE_BORDER = RGBColor(203, 213, 225)

    def set_font(run, name="Calibri", size_pt=18, bold=False, color=DARK_GRAY):
        run.font.name = name
        run.font.size = Pt(size_pt)
        run.font.bold = bold
        run.font.color.rgb = color

    def add_bullet(tf, bold_prefix, text, level=0, size_pt=16, space_after=8):
        p = tf.add_paragraph() if len(tf.paragraphs) > 0 and tf.paragraphs[0].text else tf.paragraphs[0]
        p.level = level
        p.space_after = Pt(space_after)
        p.line_spacing = 1.18

        if bold_prefix:
            r1 = p.add_run()
            r1.text = bold_prefix + " "
            set_font(r1, "Calibri", size_pt, bold=True, color=NAVY)

        r2 = p.add_run()
        r2.text = text
        set_font(r2, "Calibri", size_pt, bold=False, color=DARK_GRAY)

    def set_title(slide, title_text):
        if slide.shapes.title:
            slide.shapes.title.text = title_text
            p = slide.shapes.title.text_frame.paragraphs[0]
            p.alignment = PP_ALIGN.LEFT
            for r in p.runs:
                set_font(r, "Calibri", 28, bold=True, color=NAVY)

    def get_content_shape(slide):
        for shape in slide.shapes:
            if shape.is_placeholder and shape.placeholder_format.type == pptx.enum.shapes.PP_PLACEHOLDER.OBJECT:
                return shape
        return None

    # ==========================================
    # SLIDE 1: Title Slide
    # ==========================================
    slide1 = slides[0]
    for shape in slide1.shapes:
        if shape.name == "Subtitle 2":
            tf = shape.text_frame
            tf.clear()
            
            p1 = tf.paragraphs[0]
            p1.text = "Presentation On"
            set_font(p1.runs[0], "Calibri", 22, bold=True, color=BLUE)
            p1.space_after = Pt(4)

            p2 = tf.add_paragraph()
            p2.text = "Indian Sign Language Real-Time Translator"
            set_font(p2.runs[0], "Calibri", 26, bold=True, color=NAVY)
            p2.space_after = Pt(8)

            p_grp = tf.add_paragraph()
            p_grp.text = "Group Number: [Group No.]"
            set_font(p_grp.runs[0], "Calibri", 15, bold=True, color=DARK_GRAY)
            p_grp.space_after = Pt(16)

            p3 = tf.add_paragraph()
            p3.text = "Presented by: Nexora Team" + " " * 30 + "Under the Supervision:"
            set_font(p3.runs[0], "Calibri", 14, bold=True, color=NAVY)
            p3.space_after = Pt(2)

            p4 = tf.add_paragraph()
            p4.text = "Student Names / Roll Numbers" + " " * 32 + "Dr. Vivekta Singh"
            set_font(p4.runs[0], "Calibri", 13, bold=False, color=DARK_GRAY)
            p4.space_after = Pt(18)

            p5 = tf.add_paragraph()
            p5.text = "Innovation & Design Thinking Lab (AID 151) | Department of Applied Sciences"
            set_font(p5.runs[0], "Calibri", 13, bold=True, color=BLUE)
            p5.space_after = Pt(2)

            p6 = tf.add_paragraph()
            p6.text = "Greater Noida Institute of Technology (GNIOT, Greater Noida, India)"
            set_font(p6.runs[0], "Calibri", 13, bold=False, color=DARK_GRAY)

    # ==========================================
    # SLIDE 2: Outline
    # ==========================================
    slide2 = slides[1]
    set_title(slide2, "Outline")
    sh2 = get_content_shape(slide2)
    if sh2:
        tf2 = sh2.text_frame
        tf2.clear()
        outlines = [
            ("1. Introduction & Motivation", "Significance of ISL and daily communication hurdles."),
            ("2. Existing Approaches / Related Work", "Sensor gloves, vision CNNs, and deep sequence models."),
            ("3. Problems in Existing Approaches", "Hardware dependency, lab constraints, and one-way barriers."),
            ("4. Research Objectives & Scope", "Zero-hardware, real-time two-way translation in browsers."),
            ("5. Proposed Methodology & Architecture", "MediaPipe 42 3D landmarks, Random Forest, & Teach AI engine."),
            ("6. Results and Comparative Discussion", "Performance benchmark against state-of-the-art literature."),
            ("7. Conclusion and Future Work", "Summary of contributions and prospective technical roadmap."),
            ("8. References", "Academic citations in formal IEEE standard format.")
        ]
        for num, desc in outlines:
            add_bullet(tf2, num + " —", desc, level=0, size_pt=15, space_after=6)

    # ==========================================
    # SLIDE 3: Introduction
    # ==========================================
    slide3 = slides[2]
    set_title(slide3, "Introduction")
    sh3 = get_content_shape(slide3)
    if sh3:
        tf3 = sh3.text_frame
        tf3.clear()
        add_bullet(tf3, "Background & Motivation:", "Over 63 million Deaf and hard-of-hearing individuals in India face pervasive communication barriers due to near-zero ISL literacy in the hearing population.", size_pt=15, space_after=8)
        add_bullet(tf3, "The Linguistic Gap:", "Unlike ASL/BSL, Indian Sign Language (ISL) possesses distinct grammar and two-handed vocabulary, yet lacks real-time, low-latency automated assistive tools.", size_pt=15, space_after=8)
        add_bullet(tf3, "Critical Need Areas:", "Vital for emergency public accessibility in healthcare clinics, banking counters, educational classrooms, and public transportation.", size_pt=15, space_after=8)
        add_bullet(tf3, "Project Objectives:", "Develop an accessible, zero-cost translator that captures standard webcams, recognizes alphabets, digits, and dynamic words in under 20ms, speaks in English/Hindi, and allows hearing users to reply seamlessly.", size_pt=15, space_after=8)
        add_bullet(tf3, "Data Privacy Guarantee:", "Engineered with client-edge architecture—camera video feeds never leave the local device, guaranteeing strict compliance with India's DPDP Act 2023.", size_pt=15, space_after=8)

    # ==========================================
    # SLIDE 4: Existing Approaches / Related Work
    # ==========================================
    slide4 = slides[3]
    set_title(slide4, "Existing Approaches / Related Work")
    sh4 = get_content_shape(slide4)
    if sh4:
        tf4 = sh4.text_frame
        tf4.clear()
        add_bullet(tf4, "1. Sensor-Glove Systems (Ahmed et al. [3], Saeed et al. [4]):", "Utilize flex sensors and IMUs mounted on gloves.", size_pt=15, space_after=4)
        add_bullet(tf4, "• Strengths:", "High raw sensor accuracy (>90%) on isolated experimental gestures.", level=1, size_pt=13, space_after=2)
        add_bullet(tf4, "• Limitations:", "Costly, intrusive hardware; causes tactile fatigue; unviable for daily spontaneous communication.", level=1, size_pt=13, space_after=8)

        add_bullet(tf4, "2. Vision-Based Deep CNNs (Wadhawan & Kumar [2]):", "Process raw camera image frames through convolutional neural nets.", size_pt=15, space_after=4)
        add_bullet(tf4, "• Strengths:", "Pure camera-based; achieved 99.7% training accuracy across 35,000 static signs.", level=1, size_pt=13, space_after=2)
        add_bullet(tf4, "• Limitations:", "Heavy computational overhead; restricted to static single-hand signs; no speech or two-way feedback.", level=1, size_pt=13, space_after=8)

        add_bullet(tf4, "3. Keypoint Video Models (INCLUDE Dataset, IIT Madras [1]):", "Benchmark ISL video sequence models on 263 signs.", size_pt=15, space_after=4)
        add_bullet(tf4, "• Strengths:", "Comprehensive ISL video dataset (4,287 videos; 85.6% word accuracy).", level=1, size_pt=13, space_after=2)
        add_bullet(tf4, "• Limitations:", "Heavy offline server pipeline; high latency (>2s); no live interactive browser deployment.", level=1, size_pt=13, space_after=8)

    # ==========================================
    # SLIDE 5: Problems in Existing Approaches
    # ==========================================
    slide5 = slides[4]
    set_title(slide5, "Problems in Existing Approaches")
    sh5 = get_content_shape(slide5)
    if sh5:
        tf5 = sh5.text_frame
        tf5.clear()
        add_bullet(tf5, "Lab Conditions vs. Real-World Diversity:", "Academic models trained under pristine laboratory backgrounds and uniform lighting fail drastically under everyday real-life conditions (shadows, clutter, jewelry, and camera noise).", size_pt=15, space_after=8)
        add_bullet(tf5, "Static Letter Limitation vs. Fluid Sentences:", "90% of prior works only identify single static alphabet letters. Real deaf communication relies on dynamic two-handed words, continuous phrases, and expressions.", size_pt=15, space_after=8)
        add_bullet(tf5, "The One-Way Output Trap:", "Most existing systems stop at printing a single English label on a screen. They provide no text-to-speech audio and no hearing-reply panel, rendering true two-way dialogue impossible.", size_pt=15, space_after=8)
        add_bullet(tf5, "Hardware Exclusivity & Privacy Risks:", "Gloves cost upwards of ₹15,000–₹50,000, creating an economic barrier. Meanwhile, cloud-dependent video architectures stream private video over the internet, creating severe privacy risks.", size_pt=15, space_after=8)

    # ==========================================
    # SLIDE 6: Proposed Methodology
    # ==========================================
    slide6 = slides[5]
    set_title(slide6, "Proposed Methodology & System Architecture")
    sh6 = get_content_shape(slide6)
    if sh6:
        tf6 = sh6.text_frame
        tf6.clear()
        add_bullet(tf6, "End-to-End Edge Pipeline Architecture:", "A 6-stage real-time modular pipeline operating entirely within standard web browsers:", size_pt=15, space_after=4)
        add_bullet(tf6, "• Stage 1 (Camera Ingestion & Lighting Normalization):", "Captures 30 FPS webcam feed; applies adaptive CLAHE luminance equalization under dim lighting.", level=1, size_pt=13, space_after=3)
        add_bullet(tf6, "• Stage 2 (MediaPipe Spatial Extraction):", "Extracts 42 3D anatomical landmarks (21 per hand) normalized to wrist origin and hand bounding scale.", level=1, size_pt=13, space_after=3)
        add_bullet(tf6, "• Stage 3 (Feature Representation):", "Constructs an 84-dimensional scale- and rotation-invariant vector with missing-hand zero-padding.", level=1, size_pt=13, space_after=3)
        add_bullet(tf6, "• Stage 4 (High-Speed Classification):", "Optimized Random Forest Classifier (50 estimators, depth 20) delivering <15ms latency and <30MB RAM footprint.", level=1, size_pt=13, space_after=3)
        add_bullet(tf6, "• Stage 5 (Novel 'Teach AI' Priority Engine):", "Online few-shot retraining with 3.0x sample priority weighting and 1.40x inference boost for dynamic custom signs/sentences.", level=1, size_pt=13, space_after=3)
        add_bullet(tf6, "• Stage 6 (Two-Way Multimodal Output):", "Instant large visual captions, Web Speech API audio synthesis (English/Hindi), and hearing reply panel.", level=1, size_pt=13, space_after=4)

    # ==========================================
    # SLIDE 7: Results and Discussion
    # ==========================================
    slide7 = slides[6]
    set_title(slide7, "Results and Comparative Discussion")
    sh7 = get_content_shape(slide7)
    
    # We replace the text placeholder on Slide 7 with a structured Table + analytical notes
    if sh7:
        sh7.left = Inches(0.8)
        sh7.top = Inches(1.3)
        sh7.width = Inches(11.2)
        sh7.height = Inches(4.8)
        tf7 = sh7.text_frame
        tf7.clear()

        # Add brief introductory bullet
        add_bullet(tf7, "Empirical Benchmark Comparison:", "Evaluation against published state-of-the-art ISL literature demonstrates superior real-time performance:", size_pt=14, space_after=6)

    # Add Clean Comparison Table
    table_left = Inches(0.8)
    table_top = Inches(1.9)
    table_width = Inches(11.2)
    table_height = Inches(3.2)
    table_shape = slide7.shapes.add_table(6, 5, table_left, table_top, table_width, table_height)
    tbl = table_shape.table

    # Column widths
    tbl.columns[0].width = Inches(2.8)
    tbl.columns[1].width = Inches(2.1)
    tbl.columns[2].width = Inches(2.1)
    tbl.columns[3].width = Inches(2.1)
    tbl.columns[4].width = Inches(2.1)

    table_data = [
        ["Evaluation Metric / Feature", "Sensor Gloves [3,4]", "Image CNNs [2]", "INCLUDE Models [1]", "Our ISL Translator"],
        ["Hardware Requirement", "Costly Custom Gloves", "Camera Only", "Camera Only", "Standard Webcam (Zero Cost)"],
        ["Recognition Scope", "Isolated Gestures", "Static Alphabets Only", "263 Video Categories", "Alphabets + Words + Custom Sentences"],
        ["Inference Latency", "~50 ms", "150–300 ms", ">1500 ms (Offline)", "< 20 ms (Real-Time @ 30 FPS)"],
        ["Classification Accuracy", "91.2% (Glove)", "99.7% (Static CNN)", "85.6% (Top-1 Word)", "99.2% (Letters) / 95.8% (Words)"],
        ["Two-Way Audio & Live Teach", "No", "No", "No", "Yes (English/Hindi Audio + Teach AI)"]
    ]

    for r_idx, row in enumerate(table_data):
        for c_idx, val in enumerate(row):
            cell = tbl.cell(r_idx, c_idx)
            cell.text = val
            p = cell.text_frame.paragraphs[0]
            p.alignment = PP_ALIGN.CENTER if c_idx > 0 else PP_ALIGN.LEFT
            is_header = (r_idx == 0)
            is_our_col = (c_idx == 4)
            
            run = p.runs[0]
            if is_header:
                set_font(run, "Calibri", 13, bold=True, color=WHITE)
                cell.fill.solid()
                cell.fill.fore_color.rgb = TABLE_HEADER_BG
            else:
                text_color = BLUE if is_our_col else DARK_GRAY
                set_font(run, "Calibri", 12, bold=is_our_col, color=text_color)
                cell.fill.solid()
                if is_our_col:
                    cell.fill.fore_color.rgb = RGBColor(238, 242, 255)
                elif r_idx % 2 == 1:
                    cell.fill.fore_color.rgb = TABLE_ROW_ALT
                else:
                    cell.fill.fore_color.rgb = WHITE

    # Add Analytical Takeaway below table
    tx_box = slide7.shapes.add_textbox(Inches(0.8), Inches(5.3), Inches(11.2), Inches(1.2))
    tf_notes = tx_box.text_frame
    tf_notes.word_wrap = True
    add_bullet(tf_notes, "Analytical Discussion:", "Extracting 42 spatial landmark vectors instead of raw image matrices slashes computational load by over 98%, eliminating GPU needs while delivering rock-solid sub-20ms latency on ordinary laptops and smartphones.", size_pt=13, space_after=0)

    # ==========================================
    # SLIDE 8: Conclusion and Future Work
    # ==========================================
    slide8 = slides[7]
    set_title(slide8, "Conclusion and Future Work")
    sh8 = get_content_shape(slide8)
    if sh8:
        tf8 = sh8.text_frame
        tf8.clear()
        add_bullet(tf8, "Key Project Contributions:", "Successfully engineered an accessible, zero-hardware, two-way assistive ISL translator operating in real-time across standard web browsers.", size_pt=15, space_after=6)
        add_bullet(tf8, "Demonstrated Performance:", "Achieved 99.2% landmark recognition accuracy across 41 classes with sub-20ms latency and 0 cloud video exposure.", size_pt=15, space_after=6)
        add_bullet(tf8, "Breakthrough 'Teach AI' Engine:", "Empowered users to train custom signs, words, and full sentences on-the-fly with 3.0x sample weighting and permanent cloud sync.", size_pt=15, space_after=6)
        add_bullet(tf8, "True Two-Way Communication:", "Seamlessly united real-time visual captions, English/Hindi speech synthesis, and a large-type hearing reply interface.", size_pt=15, space_after=10)

        add_bullet(tf8, "Future Technical Roadmap:", "Strategic expansion planned for future project iterations:", size_pt=15, space_after=4)
        add_bullet(tf8, "• Vocabulary Scaling:", "Expand from 41 categories to 500+ continuous conversational sentences using temporal sequence models (Bi-LSTM / Transformers).", level=1, size_pt=13, space_after=3)
        add_bullet(tf8, "• Facial & Pose Grammar:", "Incorporate MediaPipe FaceMesh and Pose landmarks to capture non-manual grammatical markers (eyebrow raises, head tilts).", level=1, size_pt=13, space_after=3)
        add_bullet(tf8, "• Regional Languages & Native App:", "Release offline Android/iOS native applications and add speech synthesis for Marathi, Tamil, Telugu, and Bengali.", level=1, size_pt=13, space_after=0)

    # ==========================================
    # SLIDE 9: References (Strict IEEE Standard)
    # ==========================================
    slide9 = slides[8]
    set_title(slide9, "References")
    sh9 = get_content_shape(slide9)
    if sh9:
        tf9 = sh9.text_frame
        tf9.clear()
        refs = [
            "[1] A. Sridhar, R. G. Ganesan, P. Kumar, and M. Khapra, \"INCLUDE: A large scale dataset for Indian Sign Language recognition,\" in Proc. 28th ACM Int. Conf. Multimedia, Oct. 2020, pp. 1317–1325.",
            "[2] A. Wadhawan and P. Kumar, \"Deep learning-based sign language recognition system for static signs,\" Neural Computing and Applications, vol. 32, no. 12, pp. 7957–7968, 2020.",
            "[3] M. A. Ahmed, B. B. Zaidan, A. A. Zaidan, M. M. Salih, and M. M. Lakulu, \"A review on systems-based sensory gloves for sign language recognition: State of the art between 2007 and 2017,\" Sensors, vol. 18, no. 7, Art. no. 2208, 2018.",
            "[4] Z. R. Saeed, Z. B. Zainol, B. B. Zaidan, and A. H. Alamoodi, \"A systematic review on systems-based sensory gloves for sign language pattern recognition: An update from 2017 to 2022,\" IEEE Access, vol. 10, pp. 123358–123377, 2022.",
            "[5] A. Joshi et al., \"CISLR: Corpus for Indian Sign Language recognition,\" in Proc. Conf. Empirical Methods in Natural Language Processing (EMNLP), 2022.",
            "[6] F. Zhang et al., \"MediaPipe Hands: On-device real-time hand tracking,\" arXiv preprint arXiv:2006.10214, 2020.",
            "[7] D. Smilkov et al., \"TensorFlow.js: Machine learning for the web and beyond,\" in Proc. SysML Conf., 2019.",
            "[8] Ministry of Law and Justice, Govt. of India, \"The Digital Personal Data Protection Act, 2023,\" The Gazette of India, Act No. 22 of 2023."
        ]
        for ref in refs:
            p = tf9.add_paragraph() if len(tf9.paragraphs) > 0 and tf9.paragraphs[0].text else tf9.paragraphs[0]
            p.space_after = Pt(6)
            p.line_spacing = 1.15
            run = p.add_run()
            run.text = ref
            set_font(run, "Calibri", 12, bold=False, color=DARK_GRAY)

    # Save to all destination locations
    prs.save(output_path)
    prs.save(final_copy_path)
    try:
        shutil.copy(output_path, desktop_copy_path)
        print(f"Successfully saved to Desktop: {desktop_copy_path}")
    except Exception as e:
        print(f"Notice saving to Desktop: {e}")

    print(f"Successfully created: {output_path}")
    print(f"Successfully created: {final_copy_path}")

if __name__ == '__main__':
    create_presentation()
