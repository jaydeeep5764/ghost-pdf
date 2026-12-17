/**
 * Ghost PDF - Pure JS In-Memory Sample PDF Builder
 * Generates valid multi-page PDF 1.4 documents in memory so users can test
 * real PDF.js rendering, text selection, watermark analysis, and OCR workflows immediately.
 */

function escapePdfText(str) {
  return String(str).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function buildPdfBytes(pagesContent) {
  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length; // 1-indexed object number
  };

  const catalogId = addObj(''); // placeholder 1
  const pagesId = addObj(''); // placeholder 2
  const fontRegularId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  const pageIds = [];
  for (const streamContent of pagesContent) {
    const contentId = addObj(
      `<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream`
    );
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets = [0];

  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }

  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const encoder = new TextEncoder();
  return encoder.encode(pdf);
}

export function createSamplePdfFile(type = 'contract') {
  if (type === 'scanned') {
    const page1 = [
      '0.97 0.97 0.98 rg 36 36 540 720 re f',
      '0.82 0.85 0.90 RG 1 w 48 48 516 696 re S',
      '0.20 0.25 0.33 rg',
      'BT /F2 18 Tf 72 700 Td (ARCHIVAL FIELD INSPECTION RECORD) Tj ET',
      'BT /F1 11 Tf 72 672 Td (Document Reference: ARCH-2026-0842) Tj ET',
      'BT /F1 11 Tf 72 652 Td (Captured via flatbed scanner at 300 DPI) Tj ET',
      '0.75 0.78 0.84 rg 72 628 468 1.5 re f',
      '0.35 0.40 0.48 rg',
      'BT /F1 11 Tf 72 590 Td (Simulated scan layer - use OCR tab to extract editable regions.) Tj ET',
      'BT /F1 11 Tf 72 560 Td (Inspector Notes: Structural seal intact across North Wing.) Tj ET',
      'BT /F1 11 Tf 72 530 Td (Verification Code: VER-9918-NORTH) Tj ET',
      '0.85 0.22 0.22 rg',
      'BT /F2 26 Tf 165 380 Td (INTERNAL ARCHIVE COPY) Tj ET',
    ].join('\n');

    const page2 = [
      '0.97 0.97 0.98 rg 36 36 540 720 re f',
      '0.20 0.25 0.33 rg',
      'BT /F2 16 Tf 72 700 Td (PAGE 2 - SIGN-OFF LEDGER) Tj ET',
      'BT /F1 11 Tf 72 666 Td (Authorized Reviewer: Claire Vance) Tj ET',
      'BT /F1 11 Tf 72 642 Td (Date of Inspection: December 17, 2026) Tj ET',
    ].join('\n');

    const bytes = buildPdfBytes([page1, page2]);
    return new File([bytes], 'Field_Inspection_Scan_Demo.pdf', { type: 'application/pdf' });
  }

  const page1 = [
    '0.96 0.97 0.99 rg 48 640 516 96 re f',
    '0.10 0.14 0.22 rg',
    'BT /F2 20 Tf 64 702 Td (NORTHSTAR ADVISORY SERVICES) Tj ET',
    'BT /F1 11 Tf 64 680 Td (Quarterly Portfolio & Compliance Brief - Q4 2026) Tj ET',
    'BT /F1 10 Tf 64 658 Td (Prepared for: Meridian Capital Partners   |   Ref: NS-2026-Q4) Tj ET',
    'BT /F2 13 Tf 64 600 Td (1. Executive Summary) Tj ET',
    'BT /F1 11 Tf 64 576 Td (Total assets reviewed during the fourth quarter reached $142.8 million across) Tj ET',
    'BT /F1 11 Tf 64 560 Td (eight regional operating units. Audit exceptions declined by 28% year-over-year.) Tj ET',
    'BT /F2 13 Tf 64 516 Td (2. Key Deliverable Milestones) Tj ET',
    'BT /F1 11 Tf 64 492 Td (- Finalize regional compliance filings before December 31, 2026.) Tj ET',
    'BT /F1 11 Tf 64 474 Td (- Standardize vendor onboarding and NDA templates across subsidiaries.) Tj ET',
    'BT /F1 11 Tf 64 456 Td (- Complete local document archiving without external cloud uploads.) Tj ET',
    // Diagonal-style watermark visual inside the PDF stream
    '0.78 0.81 0.86 rg',
    'BT /F2 36 Tf 115 340 Td (CONFIDENTIAL DRAFT) Tj ET',
    '0.45 0.50 0.58 rg',
    'BT /F1 9 Tf 64 60 Td (Page 1 of 3   -   Sample PDF generated locally in browser memory) Tj ET',
  ].join('\n');

  const page2 = [
    '0.10 0.14 0.22 rg',
    'BT /F2 16 Tf 64 712 Td (3. Quarterly Financial Allocation) Tj ET',
    'BT /F1 11 Tf 64 682 Td (Division             Allocated Budget     Actual Spend     Variance) Tj ET',
    '0.82 0.85 0.90 rg 64 672 480 1 re f',
    '0.10 0.14 0.22 rg',
    'BT /F1 11 Tf 64 652 Td (Operations           $420,000             $398,500         +5.1%) Tj ET',
    'BT /F1 11 Tf 64 630 Td (Infrastructure       $315,000             $309,200         +1.8%) Tj ET',
    'BT /F1 11 Tf 64 608 Td (Compliance           $185,000             $179,400         +3.0%) Tj ET',
    'BT /F1 11 Tf 64 586 Td (Research & Dev       $260,000             $254,100         +2.3%) Tj ET',
    '0.78 0.81 0.86 rg',
    'BT /F2 36 Tf 115 340 Td (CONFIDENTIAL DRAFT) Tj ET',
    '0.45 0.50 0.58 rg',
    'BT /F1 9 Tf 64 60 Td (Page 2 of 3   -   Click any text line in Editor mode to preview changes) Tj ET',
  ].join('\n');

  const page3 = [
    '0.10 0.14 0.22 rg',
    'BT /F2 16 Tf 64 712 Td (4. Authorization & Sign-Off) Tj ET',
    'BT /F1 11 Tf 64 680 Td (By signing below, the committee acknowledges receipt of the Q4 compliance brief.) Tj ET',
    'BT /F1 11 Tf 64 630 Td (Authorized Representative: ___________________________________) Tj ET',
    'BT /F1 11 Tf 64 595 Td (Date: December 17, 2026) Tj ET',
    '0.45 0.50 0.58 rg',
    'BT /F1 9 Tf 64 60 Td (Page 3 of 3   -   Ghost PDF Local Session Demo) Tj ET',
  ].join('\n');

  const bytes = buildPdfBytes([page1, page2, page3]);
  return new File([bytes], 'Northstar_Q4_Brief_Sample.pdf', { type: 'application/pdf' });
}

export { escapePdfText };
