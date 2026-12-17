# Ghost PDF — Frontend Studio

A modular, local-first frontend application for browser-side PDF inspection, interactive watermark detection simulation, visual text editing preview, handwriting overlays, and simulated OCR review.

## Key Capabilities

- **Real Browser-Side PDF Rendering**: Uses an isolated PDF.js loader (`/js/utils/pdfLoader.js`) and File API to render uploaded or sample PDFs directly in browser memory without uploading documents to external servers.
- **5-Step Watermark Remover Workflow**:
  1. Upload local PDF or load sample report.
  2. Simulate detection across Vector watermark, Image watermark, Form XObjects, Transparency / SMask, Optional Content Groups, and Metadata.
  3. Select/deselect categories or draw custom rectangular regions directly on the HTML Canvas overlay.
  4. Generate a clearly labeled Demo Cleaning Preview overlay.
  5. Export the original document as an unprocessed demo download (real stream removal reserved for the future Python backend).
- **Interactive PDF Editor**:
  - Click PDF.js text-layer spans or drag custom canvas regions.
  - Edit preview text with Font Family, Size, Bold, Italic, Color, Alignment, Horizontal Scaling, and Baseline Adjustment.
  - **Handwriting Mode**: Hand Script, Hand Ink, and Hand Print presets with ink color, size, and canvas click-to-place positioning.
  - **Simulated OCR Mode**: Run simulated OCR extraction on any page and preview block replacements.
  - Full **Undo / Redo / Clear Changes** history stack.
- **Future Backend-Ready Services**: Isolated service modules in `/js/services/` controlled by `API_BASE_URL` and `USE_MOCK_API` in **Settings**.
