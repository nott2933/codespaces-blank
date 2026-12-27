import test from "node:test";
import assert from "node:assert/strict";
import { searchDocuments } from "./search.js";

const documents = [
  {
    id: "doc-1",
    name: "Physics Foundations",
    subject: "Physics",
    pages: [
      { pageNumber: 1, text: "Energy can be transferred between systems." },
      { pageNumber: 2, text: "Kinetic energy depends on mass and velocity." },
    ],
  },
  {
    id: "doc-2",
    name: "Biology Notes",
    subject: "Biology",
    pages: [{ pageNumber: 3, text: "Cells transfer energy through respiration." }],
  },
];

test("search finds pages containing every query term and returns page metadata", () => {
  assert.deepEqual(searchDocuments(documents, "energy kinetic"), [{
    documentId: "doc-1",
    documentName: "Physics Foundations",
    subject: "Physics",
    pageNumber: 2,
    snippet: "Kinetic energy depends on mass and velocity.",
  }]);
});

test("search is case-insensitive, matches across documents, and ignores empty queries", () => {
  assert.equal(searchDocuments(documents, "ENERGY").length, 3);
  assert.deepEqual(searchDocuments(documents, "   "), []);
  assert.deepEqual(searchDocuments(documents, "unknown phrase"), []);
});
