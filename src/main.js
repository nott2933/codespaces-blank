import { database } from "./database.js";
import { extractPdf } from "./pdf.js";
import { searchDocuments } from "./search.js";
import { SUBJECTS, SUBJECT_ICONS } from "./subjects.js";
import { checkWebGpu, isModelReady, loadLocalModel, streamChat, MODEL_ID } from "./local-ai.js";
import "./styles.css";

const app = document.querySelector("#app");
const navItems = [
  ["home", "Home", "⌂"],
  ["chat", "AI Chat", "✳"],
  ["library", "Library", "▤"],
  ["search", "Search", "⌕"],
  ["notebook", "Notebook", "▧"],
  ["settings", "Settings", "⚙"],
];

const state = {
  page: "home",
  documents: [],
  notes: [],
  query: "",
  selectedSubject: "All subjects",
  selectedDocumentId: "",
  activeNoteId: null,
  notice: "",
  loading: false,
  aiStatus: "checking",
  aiProgress: 0,
  aiProgressText: "Checking browser WebGPU support…",
  aiError: "",
  chatMessages: [],
  aiGenerating: false,
};

const escapeHtml = (value = "") =>
  String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);

const subjectOptions = (selected = "") =>
  SUBJECTS.map((subject) => `<option value="${subject}" ${subject === selected ? "selected" : ""}>${subject}</option>`).join("");

function setNotice(message) {
  state.notice = message;
  render();
}

async function loadData() {
  try {
    [state.documents, state.notes] = await Promise.all([database.listDocuments(), database.listNotes()]);
    render();
  } catch (error) {
    state.notice = `Local storage unavailable: ${error.message}`;
    render();
  }
}

function renderNav() {
  return navItems.map(([id, label, icon]) => `
    <button class="nav-link ${state.page === id ? "active" : ""}" data-page="${id}" aria-current="${state.page === id ? "page" : "false"}">
      <span class="nav-icon" aria-hidden="true">${icon}</span><span>${label}</span>
    </button>
  `).join("");
}

function renderHome() {
  const recentDocs = [...state.documents].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3);
  const recentNotes = [...state.notes].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3);
  return `
    <section class="page-heading">
      <div><p class="eyebrow">YOUR PRIVATE LEARNING SPACE</p><h1>Good to have you here.</h1><p class="muted">A clear place to study, question, and build understanding.</p></div>
      <span class="privacy-chip"><span class="status-dot"></span>Stored on this device</span>
    </section>
    <section class="welcome-card">
      <div><p class="eyebrow mint">GELD / YOUR STUDY DESK</p><h2>Follow the question.<br><span>Find the reasoning.</span></h2><p>Keep your textbooks, search results, and notes together. Your materials stay in this browser.</p></div>
      <div class="welcome-mark" aria-hidden="true">G<span>.</span></div>
    </section>
    <section class="stats-grid">
      <article class="stat-card"><span class="stat-icon">▤</span><span class="stat-label">TEXTBOOKS</span><strong>${state.documents.length}</strong><small>PDFs in your library</small></article>
      <article class="stat-card"><span class="stat-icon">▧</span><span class="stat-label">NOTEBOOK</span><strong>${state.notes.length}</strong><small>Saved study notes</small></article>
      <article class="stat-card"><span class="stat-icon">⌕</span><span class="stat-label">SUBJECTS</span><strong>${SUBJECTS.length}</strong><small>Areas ready to explore</small></article>
    </section>
    <section class="subject-section">
      <div class="section-title"><div><p class="eyebrow">YOUR SUBJECTS</p><h2>Choose a direction</h2></div></div>
      <div class="subject-grid">${SUBJECTS.map((subject) => `<button class="subject-card" data-subject="${subject}"><span class="subject-symbol">${SUBJECT_ICONS[subject]}</span><span>${subject}</span><span class="subject-arrow">↗</span></button>`).join("")}</div>
    </section>
    <section class="home-bottom-grid">
      <article class="panel"><div class="panel-heading"><div><p class="eyebrow">RECENTLY ADDED</p><h2>Your library</h2></div><button class="text-button" data-page="library">View all →</button></div>
        ${recentDocs.length ? recentDocs.map((doc) => `<div class="compact-row"><span class="file-icon">PDF</span><span class="row-main"><strong>${escapeHtml(doc.name)}</strong><small>${escapeHtml(doc.subject)} · ${doc.pages.length} pages</small></span></div>`).join("") : `<p class="empty-inline">Your library is ready for its first PDF.</p>`}
      </article>
      <article class="panel"><div class="panel-heading"><div><p class="eyebrow">PICK UP WHERE YOU LEFT OFF</p><h2>Recent notes</h2></div><button class="text-button" data-page="notebook">Notebook →</button></div>
        ${recentNotes.length ? recentNotes.map((note) => `<button class="compact-row note-row" data-edit-note="${note.id}"><span class="note-icon">✎</span><span class="row-main"><strong>${escapeHtml(note.title || "Untitled note")}</strong><small>${escapeHtml(note.subject)} · ${formatDate(note.updatedAt)}</small></span></button>`).join("") : `<p class="empty-inline">Your saved thoughts will appear here.</p>`}
      </article>
    </section>
  `;
}

function renderChat() {
  const statusLabels = {
    checking: "CHECKING WEBGPU",
    compatible: "READY TO DOWNLOAD",
    unsupported: "WEBGPU UNAVAILABLE",
    loading: "LOADING MODEL",
    ready: "LOCAL MODEL READY",
    error: "MODEL LOAD FAILED",
  };
  const statusClass = state.aiStatus === "ready" ? "ready" : state.aiStatus === "unsupported" || state.aiStatus === "error" ? "unavailable" : "planned";
  const progress = Math.round(Math.max(0, Math.min(1, state.aiProgress)) * 100);
  const modelStatus = state.aiStatus === "unsupported"
    ? `<div class="model-compatibility error-copy"><strong>Browser compatibility issue</strong><p>${escapeHtml(state.aiError)}</p></div>`
    : state.aiStatus === "loading"
      ? `<div class="model-progress"><div class="model-progress-heading"><span>${escapeHtml(state.aiProgressText)}</span><strong>${progress}%</strong></div><div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}"><span style="width:${progress}%"></span></div></div>`
      : state.aiStatus === "error"
        ? `<div class="model-compatibility error-copy"><strong>Could not load the model</strong><p>${escapeHtml(state.aiError)}</p><button class="secondary-button" id="retry-model">Try loading again</button></div>`
        : state.aiStatus === "ready"
          ? `<div class="model-compatibility ready-copy"><strong>Qwen 2.5 is ready</strong><p>Inference runs locally in this browser. Your model can be reused after download where browser caching permits.</p></div>`
          : state.aiStatus === "compatible"
            ? `<div class="model-compatibility"><strong>Local model available</strong><p>Download <strong>${MODEL_ID}</strong> to this browser, then ask GELD questions locally.</p><button class="primary-button" id="load-model">Download and load model <span>↓</span></button></div>`
            : `<div class="model-compatibility"><strong>Checking WebGPU</strong><p>${escapeHtml(state.aiProgressText)}</p></div>`;

  return `
    <section class="page-heading"><div><p class="eyebrow">A THOUGHTFUL STUDY PARTNER</p><h1>AI Chat</h1><p class="muted">GELD uses a local browser model. No cloud AI or paid API is used.</p></div><span class="status-badge ${statusClass}">${statusLabels[state.aiStatus]}</span></section>
    <section class="chat-shell panel">
      ${modelStatus}
      <div class="chat-transcript" id="chat-transcript" aria-live="polite">
        ${state.chatMessages.length ? state.chatMessages.map((message) => `
          <div class="chat-message ${message.role === "assistant" ? "assistant-message" : "user-message"}">
            ${message.role === "assistant" ? '<span class="avatar">G</span>' : ""}
            <div><strong>${message.role === "assistant" ? 'GELD <span class="tiny-label">LOCAL MODEL</span>' : "YOU"}</strong><p class="chat-text">${escapeHtml(message.content)}</p></div>
          </div>`).join("") : `<div class="chat-message assistant-message"><span class="avatar">G</span><div><strong>GELD <span class="tiny-label">LOCAL MODEL</span></strong><p>Load the model, then ask a study question. Responses are generated on this device.</p></div></div>`}
      </div>
      <div class="chat-capabilities"><p class="eyebrow">LOCAL CAPABILITY</p><div class="capability-list"><span>Local inference</span><span>No paid API</span><span>Streaming answers</span><span>Browser-cached model</span></div></div>
      <form class="chat-form" id="chat-form"><label class="sr-only" for="chat-input">Message GELD</label><textarea id="chat-input" placeholder="${state.aiStatus === "ready" ? (state.aiGenerating ? "GELD is answering…" : "Ask a study question…") : "Load the local model before chatting."}" ${state.aiStatus === "ready" && !state.aiGenerating ? "" : "disabled"} rows="2"></textarea><button class="primary-button" ${state.aiStatus === "ready" && !state.aiGenerating ? "" : "disabled"}>${state.aiGenerating ? "Answering…" : "Send"} <span>↑</span></button></form>
    </section>
    <section class="principles-grid"><article class="principle-card"><span>01</span><div><strong>Reason, don’t bluff</strong><p>Separate evidence from interpretation and show uncertainty.</p></div></article><article class="principle-card"><span>02</span><div><strong>Challenge assumptions</strong><p>Check the premise and make the reasoning inspectable.</p></div></article><article class="principle-card"><span>03</span><div><strong>No simulated feelings</strong><p>Be direct, curious, and focused on the question.</p></div></article></section>
  `;
}

function renderLibrary() {
  const docs = [...state.documents].sort((a, b) => b.updatedAt - a.updatedAt);
  return `
    <section class="page-heading"><div><p class="eyebrow">YOUR MATERIALS, ON YOUR DEVICE</p><h1>Textbook Library</h1><p class="muted">Import PDFs and search extracted text by phrase and page.</p></div></section>
    <section class="import-card panel"><div class="import-copy"><span class="import-symbol">＋</span><div><h2>Add a textbook</h2><p>PDF text is extracted in your browser and saved locally. Nothing is uploaded.</p></div></div>
      <form id="import-form" class="import-form"><label class="field-label" for="pdf-file">PDF FILE</label><input id="pdf-file" type="file" accept="application/pdf,.pdf" required><label class="field-label" for="pdf-subject">SUBJECT</label><select id="pdf-subject" required>${subjectOptions()}</select><button class="primary-button" type="submit" ${state.loading ? "disabled" : ""}>${state.loading ? "Reading PDF…" : "Import PDF"}</button></form>
    </section>
    <section class="library-list-section"><div class="section-title"><div><p class="eyebrow">${docs.length} ${docs.length === 1 ? "DOCUMENT" : "DOCUMENTS"}</p><h2>Your library</h2></div></div>
      ${docs.length ? `<div class="document-grid">${docs.map((doc) => `<article class="document-card panel"><div class="document-top"><span class="file-icon large">PDF</span><button class="icon-button danger" title="Delete ${escapeHtml(doc.name)}" aria-label="Delete ${escapeHtml(doc.name)}" data-delete-document="${doc.id}">×</button></div><h3>${escapeHtml(doc.name)}</h3><span class="subject-pill">${escapeHtml(doc.subject)}</span><p class="muted small">${doc.pages.length} ${doc.pages.length === 1 ? "page" : "pages"} · Added ${formatDate(doc.updatedAt)}</p><button class="text-button" data-search-document="${doc.id}">Search this textbook →</button></article>`).join("")}</div>` : `<div class="empty-state panel"><span class="empty-symbol">▤</span><h2>No textbooks yet</h2><p>Import a PDF above to extract its searchable text locally.</p></div>`}
    </section>
  `;
}

function renderSearch() {
  const scopedDocuments = state.documents.filter((document) =>
    (state.selectedSubject === "All subjects" || document.subject === state.selectedSubject)
    && (!state.selectedDocumentId || document.id === state.selectedDocumentId),
  );
  const results = searchDocuments(scopedDocuments, state.query);
  const ready = state.query.trim().length > 0;
  const availableDocuments = state.selectedSubject === "All subjects"
    ? state.documents
    : state.documents.filter((document) => document.subject === state.selectedSubject);
  return `
    <section class="page-heading"><div><p class="eyebrow">SEARCH YOUR LOCAL COLLECTION</p><h1>Find the passage.</h1><p class="muted">Results include document names and the PDF page number.</p></div></section>
    <section class="search-panel panel"><label class="sr-only" for="search-input">Search textbook content</label><span class="search-symbol">⌕</span><input id="search-input" type="search" value="${escapeHtml(state.query)}" placeholder="Try “kinetic energy” or “natural selection”" autocomplete="off"><div class="search-filters"><label class="sr-only" for="search-subject">Filter by subject</label><select class="search-filter" id="search-subject"><option>All subjects</option>${subjectOptions(state.selectedSubject)}</select><label class="sr-only" for="search-document">Filter by textbook</label><select class="search-filter document-filter" id="search-document"><option value="">All textbooks</option>${availableDocuments.map((document) => `<option value="${document.id}" ${document.id === state.selectedDocumentId ? "selected" : ""}>${escapeHtml(document.name)}</option>`).join("")}</select></div></section>
    ${!ready ? `<div class="search-empty"><span>⌕</span><p>Enter a word or phrase to search extracted textbook content.</p></div>` : results.length ? `<div class="results-heading"><span>${results.length} ${results.length === 1 ? "MATCH" : "MATCHES"}</span><span>IN YOUR LIBRARY</span></div><section class="results-list">${results.map((result) => `<article class="result-card panel"><div class="result-meta"><span class="subject-pill">${escapeHtml(result.subject)}</span><span class="page-number">PAGE ${result.pageNumber}</span></div><h3>${escapeHtml(result.documentName)}</h3><p>${highlightTerms(result.snippet, state.query)}</p></article>`).join("")}</section>` : `<div class="empty-state panel"><span class="empty-symbol">⌕</span><h2>No matches found</h2><p>Try fewer terms or check that the PDF contains selectable text.</p></div>`}
  `;
}

function highlightTerms(text, query) {
  const terms = query.trim().split(/\s+/).filter(Boolean).sort((a, b) => b.length - a.length);
  if (!terms.length) return escapeHtml(text);
  const escaped = terms.map(escapeRegex).join("|");
  return escapeHtml(text).replace(new RegExp(`(${escaped})`, "gi"), "<mark>$1</mark>");
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderNotebook() {
  const notes = [...state.notes].sort((a, b) => b.updatedAt - a.updatedAt);
  const active = notes.find((note) => note.id === state.activeNoteId);
  return `
    <section class="page-heading"><div><p class="eyebrow">THOUGHTS, SAVED LOCALLY</p><h1>Personal Notebook</h1><p class="muted">Your edits save automatically as you write.</p></div><button class="primary-button" id="new-note">＋ New note</button></section>
    <section class="notebook-layout">
      <aside class="note-list panel"><div class="note-list-heading"><span class="eyebrow">YOUR NOTES</span><span>${notes.length}</span></div>
        ${notes.length ? notes.map((note) => `<button class="note-list-item ${note.id === state.activeNoteId ? "selected" : ""}" data-edit-note="${note.id}"><span class="note-list-title">${escapeHtml(note.title || "Untitled note")}</span><span class="note-list-meta">${escapeHtml(note.subject)} · ${formatDate(note.updatedAt)}</span></button>`).join("") : `<p class="empty-inline">No notes yet. Start one when you’re ready.</p>`}
      </aside>
      <div class="note-editor panel">${active ? `<div class="note-editor-top"><span class="save-indicator"><span class="status-dot"></span> SAVED ON THIS DEVICE</span><button class="text-button danger-text" data-delete-note="${active.id}">Delete note</button></div><label class="sr-only" for="note-title">Note title</label><input class="note-title-input" id="note-title" maxlength="120" value="${escapeHtml(active.title)}" placeholder="Untitled note"><label class="field-label" for="note-subject">SUBJECT</label><select id="note-subject">${subjectOptions(active.subject)}</select><label class="field-label body-label" for="note-body">YOUR THOUGHTS</label><textarea id="note-body" placeholder="Write an idea, question, or explanation…">${escapeHtml(active.body)}</textarea><div class="note-footer"><span>${active.body.length} characters</span><span>Updated ${formatDate(active.updatedAt)}</span></div>` : `<div class="empty-state editor-empty"><span class="empty-symbol">✎</span><h2>Make room for an idea.</h2><p>Select a note or create a new one. Changes save automatically.</p><button class="secondary-button" id="new-note-empty">Create a note</button></div>`}</div>
    </section>
  `;
}

function renderSettings() {
  const totalPages = state.documents.reduce((sum, document) => sum + document.pages.length, 0);
  return `
    <section class="page-heading"><div><p class="eyebrow">YOUR DEVICE, YOUR DATA</p><h1>Settings</h1><p class="muted">Storage status and project capabilities.</p></div></section>
    <div class="settings-grid"><section class="panel settings-card"><p class="eyebrow">LOCAL STORAGE</p><h2>Saved in this browser</h2><p class="muted">GELD uses IndexedDB on this device. Your data is not sent to GELD servers.</p><div class="setting-stat"><span>Textbooks</span><strong>${state.documents.length}</strong></div><div class="setting-stat"><span>Extracted pages</span><strong>${totalPages}</strong></div><div class="setting-stat"><span>Notes</span><strong>${state.notes.length}</strong></div><p class="warning-copy">Clearing browser website data, using private browsing, or switching browsers may remove local data. Export/restore is not implemented yet.</p></section>
      <section class="panel settings-card"><p class="eyebrow">FEATURE STATUS</p><h2>Working now</h2><ul class="status-list"><li><span class="status-dot"></span>Local PDF import and text extraction</li><li><span class="status-dot"></span>Page-aware textbook search</li><li><span class="status-dot"></span>IndexedDB notebook and library</li><li><span class="status-dot"></span>WebGPU-checked WebLLM inference</li></ul><h3 class="planned-title">Current scope</h3><ul class="status-list planned-list"><li>Textbook-grounded citations are not yet implemented</li><li>Persistent AI conversation memory is not yet implemented</li></ul></section>
    </div>
    <section class="panel data-actions"><div><p class="eyebrow">DANGER ZONE</p><h2>Clear local GELD data</h2><p class="muted">Permanently deletes every imported textbook and notebook entry in this browser.</p></div><button class="danger-button" id="clear-data">Clear all local data</button></section>
  `;
}

function formatDate(timestamp) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(timestamp));
}

function render() {
  const pages = { home: renderHome, chat: renderChat, library: renderLibrary, search: renderSearch, notebook: renderNotebook, settings: renderSettings };
  app.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar"><a class="brand" href="#" data-page="home"><span class="brand-mark">G<span>.</span></span><span class="brand-copy"><strong>GELD</strong><small>LEARN WITH CLARITY</small></span></a><div class="sidebar-label">WORKSPACE</div><nav class="primary-nav" aria-label="Main navigation">${renderNav()}</nav><div class="sidebar-bottom"><div class="local-card"><span class="status-dot"></span><div><strong>Private by design</strong><small>Your work stays on this device.</small></div></div><span class="version-label">GELD · INITIAL BUILD</span></div></aside>
      <main class="main-content"><header class="mobile-header"><button class="mobile-brand" data-page="home"><span class="brand-mark">G<span>.</span></span> GELD</button><span class="privacy-chip"><span class="status-dot"></span>LOCAL</span></header><nav class="mobile-nav" aria-label="Main navigation">${renderNav()}</nav><div class="content-inner">${state.notice ? `<div class="notice" role="status"><span>${escapeHtml(state.notice)}</span><button class="notice-close" aria-label="Dismiss message">×</button></div>` : ""}${pages[state.page]()}</div><footer class="mobile-footer">GELD · YOUR PRIVATE LEARNING SPACE</footer></main>
    </div>
  `;
  bindEvents();
}

function navigate(page) {
  if (!navItems.some(([id]) => id === page)) return;
  state.page = page;
  state.notice = "";
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function bindEvents() {
  app.querySelectorAll("[data-page]").forEach((button) => button.addEventListener("click", (event) => {
    event.preventDefault();
    navigate(button.dataset.page);
  }));
  app.querySelectorAll("[data-subject]").forEach((button) => button.addEventListener("click", () => {
    state.selectedSubject = button.dataset.subject;
    state.selectedDocumentId = "";
    state.query = "";
    navigate("search");
  }));
  app.querySelectorAll("[data-edit-note]").forEach((button) => button.addEventListener("click", () => {
    state.activeNoteId = button.dataset.editNote;
    navigate("notebook");
  }));
  app.querySelectorAll("[data-search-document]").forEach((button) => button.addEventListener("click", () => {
    const document = state.documents.find((item) => item.id === button.dataset.searchDocument);
    state.selectedSubject = document?.subject ?? "All subjects";
    state.selectedDocumentId = document?.id ?? "";
    state.query = "";
    navigate("search");
  }));
  app.querySelector(".notice-close")?.addEventListener("click", () => {
    state.notice = "";
    render();
  });

  const importForm = app.querySelector("#import-form");
  importForm?.addEventListener("submit", importDocument);
  app.querySelectorAll("[data-delete-document]").forEach((button) => button.addEventListener("click", () => deleteDocument(button.dataset.deleteDocument)));
  app.querySelector("#search-input")?.addEventListener("input", (event) => {
    const position = event.target.selectionStart;
    state.query = event.target.value;
    render();
    const input = app.querySelector("#search-input");
    input.focus();
    input.setSelectionRange(position, position);
  });
  app.querySelector("#search-subject")?.addEventListener("change", (event) => {
    state.selectedSubject = event.target.value;
    state.selectedDocumentId = "";
    render();
  });
  app.querySelector("#search-document")?.addEventListener("change", (event) => {
    state.selectedDocumentId = event.target.value;
    render();
  });
  app.querySelector("#new-note")?.addEventListener("click", createNote);
  app.querySelector("#new-note-empty")?.addEventListener("click", createNote);
  app.querySelector("#note-title")?.addEventListener("input", saveActiveNote);
  app.querySelector("#note-body")?.addEventListener("input", saveActiveNote);
  app.querySelector("#note-subject")?.addEventListener("change", saveActiveNote);
  app.querySelectorAll("[data-delete-note]").forEach((button) => button.addEventListener("click", () => deleteNote(button.dataset.deleteNote)));
  app.querySelector("#clear-data")?.addEventListener("click", clearData);
  app.querySelector("#load-model")?.addEventListener("click", loadModel);
  app.querySelector("#retry-model")?.addEventListener("click", loadModel);
  app.querySelector("#chat-form")?.addEventListener("submit", submitChat);
}

async function initializeModelStatus() {
  try {
    const result = await checkWebGpu();
    if (result.compatible) {
      state.aiStatus = "compatible";
      state.aiProgressText = result.message;
    } else {
      state.aiStatus = "unsupported";
      state.aiError = result.message;
    }
  } catch (error) {
    state.aiStatus = "unsupported";
    state.aiError = `Could not check WebGPU support: ${error.message}`;
  }
  if (state.page === "chat") render();
}

async function loadModel() {
  if (isModelReady()) {
    state.aiStatus = "ready";
    render();
    return;
  }
  state.aiStatus = "loading";
  state.aiProgress = 0;
  state.aiProgressText = "Preparing the local model…";
  state.aiError = "";
  render();

  try {
    await loadLocalModel((report) => {
      state.aiProgress = report.progress;
      state.aiProgressText = report.cached
        ? `Using cached model files · ${report.text}`
        : report.text;
      if (state.page === "chat") render();
    });
    state.aiStatus = "ready";
    state.aiProgress = 1;
    state.aiProgressText = "Model loaded.";
  } catch (error) {
    state.aiStatus = "error";
    state.aiError = error?.message
      ? `${error.message} Check your connection for the first download, available storage, and WebGPU device memory.`
      : "The model could not be downloaded or initialized.";
  }
  if (state.page === "chat") render();
}

async function submitChat(event) {
  event.preventDefault();
  if (state.aiStatus !== "ready" || state.aiGenerating) return;
  const input = app.querySelector("#chat-input");
  const prompt = input?.value.trim();
  if (!prompt) return;

  state.chatMessages.push({ role: "user", content: prompt });
  state.chatMessages.push({ role: "assistant", content: "" });
  state.aiGenerating = true;
  render();

  const assistantIndex = state.chatMessages.length - 1;
  const assistantElement = app.querySelectorAll(".chat-text")[assistantIndex];

  const context = state.documents
    .slice(0, 3)
    .map((document) => {
      const text = document.pages.slice(0, 3).map((page) => page.text).join("\n").slice(0, 1200);
      return `Source: ${document.name}\n${text}`;
    })
    .join("\n\n");

  const messages = [
    {
      role: "system",
      content: "You are GELD, a precise study assistant. Answer directly, distinguish facts from assumptions, and admit uncertainty. Inference is local and private. " +
        (context ? `Use the following locally stored textbook excerpts only when relevant:\n${context}` : ""),
    },
    ...state.chatMessages.slice(0, -1).slice(-12).map(({ role, content }) => ({ role, content })),
  ];

  try {
    await streamChat(messages, (_token, fullText) => {
      state.chatMessages[assistantIndex].content = fullText;
      if (assistantElement) assistantElement.textContent = fullText;
    });
  } catch (error) {
    state.chatMessages[assistantIndex].content =
      `I could not generate a response: ${error?.message || "The local model stopped unexpectedly."} Try loading the model again.`;
    if (assistantElement) assistantElement.textContent = state.chatMessages[assistantIndex].content;
  } finally {
    state.aiGenerating = false;
    if (state.page === "chat") render();
  }
}

async function importDocument(event) {
  event.preventDefault();
  const fileInput = app.querySelector("#pdf-file");
  const subject = app.querySelector("#pdf-subject").value;
  const file = fileInput.files?.[0];
  if (!file) return;

  state.loading = true;
  state.notice = "";
  render();
  try {
    const pages = await extractPdf(file);
    if (!pages.length) throw new Error("This PDF has no readable pages.");
    const document = {
      id: createId(),
      name: file.name.replace(/\.pdf$/i, ""),
      subject,
      pages,
      updatedAt: Date.now(),
    };
    await database.saveDocument(document);
    state.documents.push(document);
    state.notice = `Imported “${document.name}” (${pages.length} pages) to this device.`;
  } catch (error) {
    state.notice = `Could not import PDF: ${error.message}`;
  } finally {
    state.loading = false;
    render();
  }
}

async function deleteDocument(id) {
  const document = state.documents.find((item) => item.id === id);
  if (!document || !window.confirm(`Delete “${document.name}” and its extracted text from this device?`)) return;
  try {
    await database.deleteDocument(id);
    state.documents = state.documents.filter((item) => item.id !== id);
    if (state.selectedDocumentId === id) state.selectedDocumentId = "";
    state.notice = `Deleted “${document.name}” from this device.`;
  } catch (error) {
    state.notice = `Could not delete textbook: ${error.message}`;
  }
  render();
}

async function createNote() {
  const note = { id: createId(), title: "", subject: SUBJECTS[0], body: "", updatedAt: Date.now() };
  try {
    await database.saveNote(note);
    state.notes.push(note);
    state.activeNoteId = note.id;
    state.notice = "";
    render();
    app.querySelector("#note-title")?.focus();
  } catch (error) {
    setNotice(`Could not create note: ${error.message}`);
  }
}

function createId() {
  return typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `geld-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

let saveTimer;
function saveActiveNote() {
  window.clearTimeout(saveTimer);
  const title = app.querySelector("#note-title");
  const body = app.querySelector("#note-body");
  const subject = app.querySelector("#note-subject");
  const note = state.notes.find((item) => item.id === state.activeNoteId);
  if (!note || !title || !body || !subject) return;

  note.title = title.value;
  note.body = body.value;
  note.subject = subject.value;
  note.updatedAt = Date.now();
  const count = app.querySelector(".note-footer span");
  if (count) count.textContent = `${note.body.length} characters`;
  const timestamp = app.querySelector(".note-footer span:last-child");
  if (timestamp) timestamp.textContent = "Saving…";

  saveTimer = window.setTimeout(async () => {
    try {
      await database.saveNote(note);
      const label = app.querySelector(".note-footer span:last-child");
      if (label && state.activeNoteId === note.id) label.textContent = `Updated ${formatDate(note.updatedAt)}`;
      const item = app.querySelector(`[data-edit-note="${note.id}"] .note-list-title`);
      if (item) item.textContent = note.title || "Untitled note";
    } catch (error) {
      state.notice = `Could not save note: ${error.message}`;
      render();
    }
  }, 250);
}

async function deleteNote(id) {
  const note = state.notes.find((item) => item.id === id);
  if (!note || !window.confirm("Delete this note from this device?")) return;
  try {
    await database.deleteNote(id);
    state.notes = state.notes.filter((item) => item.id !== id);
    state.activeNoteId = state.notes[0]?.id ?? null;
    state.notice = "Note deleted from this device.";
  } catch (error) {
    state.notice = `Could not delete note: ${error.message}`;
  }
  render();
}

async function clearData() {
  if (!window.confirm("Permanently delete all textbooks and notes stored by GELD in this browser?")) return;
  try {
    await database.clearAll();
    state.documents = [];
    state.notes = [];
    state.activeNoteId = null;
    state.notice = "All GELD data was cleared from this device.";
  } catch (error) {
    state.notice = `Could not clear local data: ${error.message}`;
  }
  render();
}

render();
loadData();
initializeModelStatus();
registerOfflineCache();

function registerOfflineCache() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((error) => {
    console.error("GELD offline cache registration failed:", error);
    state.notice = "Offline app caching could not be enabled in this browser.";
    render();
  });
}
