# GELD

GELD (Guided Educational Learning Database) is a local-first study workspace for Physics, Chemistry, Biology, Mathematics, English, and Philosophy. The initial project provides a responsive web app designed for iPad Safari and desktop browsers.

## Run locally

Requirements: Node.js 20.19+ or 22.12+.

```sh
npm install
npm run dev
```

Open the local address printed by Vite. To create and preview a production build:

```sh
npm run build
npm run preview
```

For iPad Safari testing on the same local network, run `npm run dev -- --host 0.0.0.0`, then open the development server's network address on the iPad. A secure context is required for some browser capabilities; use HTTPS for a deployed instance.

## What works

- **Home dashboard:** subject shortcuts, local counts, and recent items.
- **Textbook library:** choose a PDF and subject, extract selectable text page-by-page with PDF.js in the browser, and store extracted page text in IndexedDB. Delete imported documents from the library.
- **Search:** search all terms across extracted PDF text and see matching document, subject, page number, and snippet.
- **Personal notebook:** create, edit, categorize, and delete notes. Changes are saved to IndexedDB while typing.
- **Settings:** inspect local data counts or explicitly clear all GELD documents and notes.
- **AI Chat:** a real browser-local WebLLM engine using `Qwen2.5-1.5B-Instruct-q4f16_1-MLC`, with WebGPU compatibility checks, download progress, retryable loading errors, streamed responses, and browser caching support.

## Architecture

- `src/main.js` owns the navigation, UI rendering, and feature event handlers.
- `src/database.js` wraps IndexedDB operations for documents and notes.
- `src/pdf.js` extracts text with `pdfjs-dist`; PDF.js worker assets are bundled locally by Vite.
- `src/search.js` implements local, all-terms page matching.
- `src/local-ai.js` owns WebGPU checks, WebLLM model loading/caching, and streamed chat inference.
- `src/subjects.js` contains the supported subject list.
- `src/styles.css` provides the responsive dark interface.

The AI boundary is `src/local-ai.js`. GELD downloads the initial model into browser-managed caches after the user starts loading it and then performs inference through WebLLM's WebGPU runtime. No paid API or inference server is used.

## Privacy and offline use

Imported PDFs are read in the browser; the original PDF bytes are not retained, and extracted page text plus metadata are stored in this browser's IndexedDB. Neither textbooks nor notes are uploaded by this application. Use a local installation or a trusted static host. The interface uses system fonts and makes no external font request. The production build registers a service worker that caches the app shell and same-origin assets as they are accessed. After the first online visit, reopen GELD once while online so its service worker can control the page and cache the loaded app resources; resources never visited online cannot be available offline. No AI model files are bundled.

## Known Safari and iPad limitations

- Browser storage is device- and browser-specific. Safari can evict website storage under device pressure, and private browsing, clearing website data, or switching browsers may make it unavailable. Service-worker caches are also subject to browser storage eviction. Keep independent copies of important source PDFs and notes; export/restore is not implemented.
- iPadOS storage quotas and available memory vary. Very large PDFs may fail during extraction or exhaust memory; import one large textbook at a time. Scanned/image-only PDFs have no selectable text, because OCR is not implemented.
- PDF.js uses a worker bundled locally by Vite. Test imports against the exact iPadOS/Safari version and hosting setup you use; restricted local-file launches are not supported, so serve GELD over HTTP(S).
- Local model download size, RAM, thermal limits, and WebGPU availability constrain supported iPads and browsers. The app reports incompatibility instead of attempting model loading on unsupported devices.
- The app is designed for touch and small screens; Safari's browser chrome and on-screen keyboard reduce the available viewport while editing. Service workers require a secure context (HTTPS, or localhost); opening the app directly as a `file://` document is unsupported.

## Tests

Run `npm test` for focused PDF text-extraction, textbook search, and IndexedDB persistence tests; run `npm run build` to validate production bundling.
