import test from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import { database } from "./database.js";

test("documents and notes persist, can be deleted, and can be cleared", async () => {
  globalThis.window = { indexedDB };
  await database.clearAll();

  const document = {
    id: "document-test",
    name: "Physics",
    subject: "Physics",
    pages: [{ pageNumber: 1, text: "Energy and motion" }],
    updatedAt: 1,
  };
  const note = { id: "note-test", title: "Study", subject: "Physics", body: "Review motion", updatedAt: 2 };

  await database.saveDocument(document);
  await database.saveNote(note);
  assert.deepEqual(await database.listDocuments(), [document]);
  assert.deepEqual(await database.getDocument(document.id), document);
  assert.deepEqual(await database.listNotes(), [note]);

  await database.deleteDocument(document.id);
  assert.deepEqual(await database.listDocuments(), []);
  await database.clearAll();
  assert.deepEqual(await database.listNotes(), []);
});
