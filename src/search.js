export function searchDocuments(documents, query) {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];

  return documents.flatMap((document) =>
    document.pages.flatMap((page) => {
      const normalized = page.text.toLocaleLowerCase();
      if (!terms.every((term) => normalized.includes(term))) return [];
      const firstTermIndex = Math.min(...terms.map((term) => normalized.indexOf(term)).filter((index) => index >= 0));
      const start = Math.max(0, firstTermIndex - 70);
      const end = Math.min(page.text.length, firstTermIndex + 150);
      return [{
        documentId: document.id,
        documentName: document.name,
        subject: document.subject,
        pageNumber: page.pageNumber,
        snippet: `${start > 0 ? "…" : ""}${page.text.slice(start, end)}${end < page.text.length ? "…" : ""}`,
      }];
    }),
  );
}
