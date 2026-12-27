import test from "node:test";
import assert from "node:assert/strict";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { extractPdfPages } from "./pdf-text.js";

function makePdf(text) {
  const content = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
  ];
  let source = "%PDF-1.4\n";
  const offsets = [0];
  for (let index = 0; index < objects.length; index += 1) {
    offsets.push(Buffer.byteLength(source));
    source += `${index + 1} 0 obj\n${objects[index]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(source);
  source += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) source += `${String(offset).padStart(10, "0")} 00000 n \n`;
  source += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new TextEncoder().encode(source);
}

test("PDF text extraction returns normalized text with its page number", async () => {
  const bytes = makePdf("GELD PDF test content");
  const file = {
    name: "sample.pdf",
    type: "application/pdf",
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  };
  const pdfAdapter = {
    getDocument: ({ data }) => pdfjsLib.getDocument({
      data,
      disableWorker: true,
      verbosity: pdfjsLib.VerbosityLevel.ERRORS,
    }),
  };

  assert.deepEqual(await extractPdfPages(file, pdfAdapter), [
    { pageNumber: 1, text: "GELD PDF test content" },
  ]);
});

test("PDF extraction rejects non-PDF files", async () => {
  await assert.rejects(
    extractPdfPages({ name: "notes.txt", type: "text/plain", arrayBuffer: async () => new ArrayBuffer(0) }, {}),
    /Choose a PDF file/,
  );
});
