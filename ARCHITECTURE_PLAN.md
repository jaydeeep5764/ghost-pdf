# Ghost PDF: Universal Watermark Remover & In-Place PDF Editor
## Architecture & Implementation Blueprint for Antigravity / AI Agents

---

## 1. System Overview & Invariants

**Ghost PDF** is a high-performance, local-only document processing engine and interactive web workspace delivering two distinct core capabilities in a **single unified process**:

1. **Mode 1: Universal Watermark & Document Sanitizer**
   - Automatically detects and surgically strips vector, raster, and structural watermarks from PDFs.
   - Cleans hidden metadata, tracking artifacts (Machine Identification Codes / Yellow Printer Dots), and structural overlays (Form XObjects, SMasks, Optional Content Groups / OCGs).
   - Sanitizes Office documents (`.docx`, `.pptx`, `.xlsx`) by parsing OpenXML structures.
2. **Mode 2: Pixel-Perfect In-Place PDF Text & Handwriting Editor**
   - Mutates native PostScript content streams without rasterizing or damaging vector typography.
   - Anchors replacements to exact sub-pixel baselines with dynamic horizontal scaling (`morph` matrix) so text **never shrinks vertically**.
   - Handles multi-line paragraph reflow with automatic line-break rebalancing.
   - Processes scanned PDFs via embedded neural OCR (RapidOCR ONNX), removes old text using Telea inpainting (`cv2.inpaint`) with lined-paper rule preservation, and re-typesets matching fonts.
   - Emulates authentic handwritten corrections with realistic ink jitter, baseline drift, and TrueType cursive typography.

### Guiding Principles
- **Zero Cloud Leakage**: 100% of PDF parsing, OCR inference, inpainting, and rendering executes locally or within a private container. No external API calls, tracking, or cloud dependencies.
- **Fail-Closed Session Isolation**: Multi-tab and multi-user support via client-generated `X-Session-Id` headers. Every session maintains its own isolated in-memory PDF document instance guarded by thread locks and LRU eviction.
- **Lightweight Single-Process Architecture**: Python standard HTTP server + PyMuPDF + RapidOCR (CPU ONNX) + OpenCV Headless + Vanilla HTML5/JS frontend (no Node/npm build steps required).

---

## 2. Technology Stack & Dependencies

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Runtime** | Python 3.11+ | Core engine & backend orchestration |
| **PDF Manipulation** | `pymupdf` ($\ge$ 1.24.0) | High-speed C-binding (MuPDF) for PDF DOM, vector streams, and font metrics |
| **Neural OCR** | `rapidocr-onnxruntime` ($\ge$ 1.3.0) | Fast CPU-based ONNX inference for scanned page text detection & recognition |
| **Image Processing** | `opencv-python-headless` ($\ge$ 4.9.0) | High-speed inpainting, yellow-dot detection, morphological filtering |
| **Array & Imaging** | `numpy` ($\ge$ 1.26.0), `pillow` ($\ge$ 10.0.0) | Raw pixmap buffer manipulation and fast JPEG base64 encoding |
| **Office Formats** | Standard Library (`zipfile`, `xml.etree`) | Native OpenXML parsing for DOCX/PPTX/XLSX sanitization |
| **Frontend** | Vanilla HTML5 / Modern CSS / Vanilla JS | Zero-build UI with Lucide SVG icons and Canvas interactive overlay |
| **Deployment** | Docker (`python:3.11-slim`) | Hugging Face Spaces / Cloud Run compatible container (Port 7860/3000) |

---

## 3. High-Level Architecture

```mermaid
flowchart TD
    Client["Browser UI (Vanilla JS + HTML5)<br/>X-Session-Id Header"]
    
    subgraph Backend ["Python Unified Server (web/server.py)"]
        Router["HTTP Request Handler & Router"]
        SessionMgr["Session Manager (Thread-Safe SESSIONS Dict, LRU 1hr)"]
        
        subgraph Mode1 ["Mode 1: Watermark Engine (watermark_engine.py)"]
            DocInspector["PDF Structure Inspector"]
            XObjectCleaner["Form XObject & SMask Pruner"]
            VectorFilter["Bézier Diagonal Path Filter"]
            MICDetector["Printer Tracking Dot (MIC) Inpainter"]
            OpenXMLSanitizer["Office OpenXML Sanitizer"]
        end
        
        subgraph Mode2 ["Mode 2: In-Place PDF Editor (universal_engine.py)"]
            StreamMutator["PostScript Content Stream Mutator"]
            BaselineCalc["Sub-Pixel Baseline & Morph Matrix Anchor"]
            OCR["RapidOCR ONNX Engine (120 DPI)"]
            Inpainter["OpenCV Telea Inpainter (Ruled Paper Preserving)"]
            FontResolver["Cross-Platform TrueType / Base-14 Font Resolver"]
        end
    end

    Client -->|"POST /api/upload (PDF File)"| Router
    Router --> SessionMgr
    SessionMgr --> Mode1
    SessionMgr --> Mode2
    Mode1 -->|"Sanitized Bytes"| SessionMgr
    Mode2 -->|"Mutated Bytes"| SessionMgr
    SessionMgr -->|"Base64 Preview / Raw PDF Download"| Client
```

---

## 4. Module Specifications

### Module 1: `watermark_engine.py` (Mode 1 Engine)

#### Responsibilities
1. **Structural PDF Inspection**:
   - Parses Page Dictionary `/Resources` $\rightarrow$ `/XObject` looking for Subtype `/Form`.
   - Identifies transparency groups, `/SMask` overlays, and `/OCG` (Optional Content Groups) layers frequently used to stamp confidential notices.
2. **PostScript Stream Vector Watermark Pruner**:
   - Parses raw page content drawing commands (`page.get_drawings()`).
   - Identifies diagonal text or vector lines by checking rotation angle ($30^\circ \le |\theta| \le 60^\circ$), low opacity ($\alpha < 0.35$), or repeated identical transformation matrices across pages.
   - Cleans the content stream by redacting or omitting matching drawing operators.
3. **Machine Identification Codes (MIC / Yellow Tracking Dots)**:
   - Scans image pixmaps in the blue/yellow color difference channel ($Y - B$).
   - Identifies repeating $15 \times 8$ or grid dot matrices printed at $300+$ DPI.
   - Applies morphological erosion and local median inpainting to neutralize surveillance dots without altering legitimate character strokes.
4. **Office OpenXML Sanitizer (`clean_office_document`)**:
   - Unpacks ZIP container for `.docx`, `.pptx`, `.xlsx`.
   - Strips `word/header*.xml`, `word/footer*.xml`, `ppt/slideMasters/`, and drawing shapes containing `v:shape` with `type="#_x0000_t136"` (WordArt watermarks).
   - Sanitizes `docProps/core.xml` and `docProps/app.xml` (author, organization, revision counts).

---

### Module 2: `universal_engine.py` (Mode 2 Engine)

#### 1. Baseline Anchoring & The Non-Shrink Rule
Traditional PDF editors shrink text when replacement strings are longer than the original. Ghost PDF enforces a strict **non-shrinking invariant**:
- Font size $S_{font}$ is derived from the original span's vertical ascent and descent:
  $$\text{baseline\_y} = \text{rect.y1} - \text{descent\_offset}$$
- When replacement text length exceeds the target bounding box width $W_{target}$:
  - Do **NOT** decrease font size.
  - Compute horizontal scaling factor:
    $$S_x = \frac{W_{target}}{\text{fitz.get_text_length}(text, fontname, S_{font})}$$
  - Construct affine transformation matrix:
    $$\mathbf{M} = \begin{bmatrix} S_x & 0 \\ 0 & 1 \\ 0 & 0 \end{bmatrix}$$
  - Call `page.insert_font(...)` and `page.insert_text(..., morph=(point, matrix))`.
  - Result: Text tightens horizontally like authentic typesetting while line height and baseline remain rock-solid.

#### 2. Vector Stream Text Removal vs. Scanned Inpainting
- **Native Vector PDF**:
  1. Locates existing text span coordinates via `page.get_text("rawdict")`.
  2. Samples background color immediately adjacent to the bounding box (avoiding stroke colors).
  3. Draws an exact background-matched redaction rectangle (`page.draw_rect(..., fill=bg_color, stroke=None)`).
  4. Redacts underlying vector characters from the content stream so old text is not selectable or indexed.
  5. Inserts new text at the calculated baseline.
- **Scanned Document (Bitmap Page)**:
  1. Runs `RapidOCR` to obtain bounding boxes, baseline estimates, and text transcripts.
  2. Extracts pixel patch around target text box.
  3. Analyzes horizontal row gradients to detect if the text is on **ruled notebook lines**:
     - If horizontal line energy exceeds threshold, creates a 1D horizontal dilation mask.
     - Runs `cv2.inpaint(patch, mask, inpaintRadius=2, flags=cv2.INPAINT_TELEA)` to reconstruct notebook rules seamlessly.
  4. Encodes repaired pixmap back to the PDF page and writes replacement text on top.

#### 3. Cross-Platform Font Resolver
Resolves requested styles to high-quality system or fallback fonts across Windows, Linux (Debian/Ubuntu), and macOS:

```python
FONT_FALLBACK_MAP = {
    # Standard Sans
    "helv": ["Arial.ttf", "liberation2/LiberationSans-Regular.ttf", "crosextra/carlito/Carlito-Regular.ttf"],
    "helv_bold": ["Arialbd.ttf", "liberation2/LiberationSans-Bold.ttf"],
    # Times / Serif
    "times": ["Times.ttf", "liberation2/LiberationSerif-Regular.ttf"],
    # Modern Office Sans
    "calibri": ["Calibri.ttf", "crosextra/carlito/Carlito-Regular.ttf"],
    # Handwriting Styles
    "hand_script": ["segscript.ttf", "DancingScript-Regular.ttf"],
    "hand_ink": ["Inkfree.ttf", "Humor-Sans.ttf", "Caveat-Regular.ttf"],
    "hand_print": ["segoepr.ttf", "Comic.ttf"]
}
```

---

### Module 3: `web/server.py` (Backend & Session Management)

#### Responsibilities
- Serves static assets (`index.html`, icons, CSS) from `web/`.
- Implements thread-safe session dictionary `SESSIONS: dict[str, dict]`:
  ```python
  SESSION = {
      "doc": fitz.Document,
      "pdf_bytes": bytes,
      "page_count": int,
      "last_accessed": float,  # time.time()
      "ocr_cache": dict[int, list]
  }
  ```
- **LRU Session Eviction**: Background cleaner purges sessions idle for $> 3600\text{ s}$ or if active session count exceeds $25$ instances.
- **REST API Routes**:
  - `POST /api/upload`: Receives multipart PDF, registers new session, returns `{ "session_id": "...", "page_count": N }`.
  - `GET /api/page/<idx>`: Renders high-speed base64 JPEG preview (quality 88) at 150 DPI.
  - `GET /api/ocr/<idx>`: Runs RapidOCR on page `<idx>`, returns array of spans `[{ "rect": [x0,y0,x1,y1], "text": "...", "font": "..." }]`.
  - `POST /api/watermark/analyze`: Scans page structure and returns detected watermarks, XObjects, and metadata tags.
  - `POST /api/watermark/clean`: Executes structural stripping and returns cleaned preview.
  - `POST /api/apply-edits`: Receives edit list `[{ "page": P, "edits": [...] }]`, applies vector/inpaint changes, and updates session document.
  - `GET /api/download`: Streams finalized, deflated PDF bytes.
  - `GET /health`: Healthcheck probe returning `{"status": "ok"}`.

---

### Module 4: `web/index.html` (Frontend UI)

- **Interactive Canvas Overlay**:
  - Two-layer viewport: Bottom layer is `<img id="pagePreview">`, top layer is `<canvas id="overlayCanvas">`.
  - Bounding boxes from native PDF text dict or RapidOCR are rendered as hoverable, clickable regions.
- **Dual-Mode Toolbar Switcher**:
  - Tab 1: Watermark Remover (Auto-Detect, Clean Hidden Streams, Inpaint Custom Box, Sanitize Metadata).
  - Tab 2: PDF In-Place Editor (Text Replacement, Font Family Selector, Size, Line Alignment, Handwriting Presets, Rule-Preserving Inpaint Toggle).
- **Session Continuity**:
  - Automatically generates a UUID4 `GHOST_SESSION_ID` stored in browser `sessionStorage`.
  - Patches `window.fetch` to inject `X-Session-Id` header into all backend communications.

---

## 5. Deployment Guide: Docker & Hugging Face Spaces

### `Dockerfile` Specification
```dockerfile
FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 \
    PORT=7860 \
    DEBIAN_FRONTEND=noninteractive

WORKDIR /app

# Install system dependencies, OpenCV GL dependencies, and Linux fonts
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libgl1 \
    libglib2.0-0 \
    fonts-liberation2 \
    fonts-crosextra-carlito \
    fonts-dejavu-core \
    fonts-humor-sans \
    && rm -rf /var/lib/apt/lists/*

# Install Python requirements
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Create non-root user (Hugging Face Spaces requirement)
RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH

# Copy application code
COPY --chown=user:user . .

EXPOSE 7860

CMD ["python", "web/server.py"]
```

### Hugging Face Spaces Remote Push Steps
If Git fails during `git push hf main` due to credentials or divergence:

1. **Obtain Write Access Token**:
   - Go to [Hugging Face Settings $\rightarrow$ Tokens](https://huggingface.co/settings/tokens).
   - Create a token with **Write** permissions.
2. **Execute Force Push with Embedded Token**:
   ```powershell
   cd i:\Projects\reverse_engineer\pdf_engine
   git push https://USER:YOUR_HF_TOKEN@huggingface.co/spaces/Jay5764/docker main --force
   ```
   *(Replace `USER` with your HF username and `YOUR_HF_TOKEN` with the generated `hf_...` token).*
3. **Verify Deployment**:
   - Hugging Face automatically detects `README.md` with `sdk: docker` and `app_port: 7860`.
   - The container builds in $\sim 2$ minutes and launches the full Ghost PDF interface.

---

## 6. Verification & Test Suite

To verify any modifications or new features, execute the test suites from `pdf_engine`:

```bash
# 1. Pipeline & Typography Anchor Test
python test_pipeline.py

# 2. Non-Shrinking Horizontal Scaling (morph matrix) Test
python test_no_shrink_bold.py

# 3. Multi-Line Reflow Test
python test_multiline_engine.py

# 4. Universal Watermark & Sanitization Suite (21 tests)
python test_watermark_engine.py

# 5. Full End-to-End User Workflow & HTTP Multi-Session Test
python test_user_workflow.py
```

---

## 7. How an Agent / Developer Should Extend This System

When adding new features:
1. **Adding a New Watermark Type**: Add detection heuristics inside `PDFWatermarkSanitizer.inspect_page()` in `watermark_engine.py`, then add the corresponding removal pass in `sanitize_pdf()`.
2. **Adding New Fonts**: Add TTF files under `pdf_engine/fonts/` or register the font family name in `universal_engine.py` (`FONT_FALLBACK_MAP`).
3. **Enhancing OCR Performance**: RapidOCR models in ONNX runtime are pre-warmed on server startup. If specialized language models are needed, place the ONNX models in `~/.rapidocr/` and pass the path to `RapidOCR(det_model_dir=..., rec_model_dir=...)`.
