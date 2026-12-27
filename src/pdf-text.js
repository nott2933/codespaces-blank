export async function extractPdfPages(file, pdfjsLib) {
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    throw new Error("Choose a PDF file.");
  }

  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data });
  const pdf = await loadingTask.promise;
  const pages = [];

  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push({
        pageNumber,
        text: content.items.map((item) => ("str" in item ? item.str : "")).join(" ").replace(/\s+/g, " ").trim(),
      });
    }
  } finally {
    await pdf.destroy();
  }

  return pages;
}
