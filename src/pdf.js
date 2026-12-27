import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { extractPdfPages } from "./pdf-text.js";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const extractPdf = (file) => extractPdfPages(file, pdfjsLib);
