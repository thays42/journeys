// The question card's plain sentence: built from the model, not the raw question words.
import { test } from "node:test";
import assert from "node:assert/strict";
import { explainQuestion } from "../src/app/question-card.js";

const text = (parts) => parts.map((p) => (typeof p === "string" ? p : p.b || p.i)).join("");
const data = { project: { personas: { sam: { label: "Sam" } }, objects: { list: { label: "List" } } } };
const uc = { id: "uc-a", title: "Archive a list", steps: [{ id: "s1", actor: "sam", action: "Open the list, tap Archive." }] };

test("a while-held question says the step, the state, what can change it, and asks what then", () => {
  const x = explainQuestion(data, uc, { key: "object:list:deleted@s1", kind: "object", anchor: "s1", question: "while held: list archived -> deleted (timer)" });
  assert.equal(text(x.situation), "After step 1 (Open the list, tap Archive), the list is archived. While this use case goes on, a timer can move it to deleted. What happens then?");
  assert.equal(x.where.n, 1);
  assert.match(x.why.text, /List can go from archived to deleted/);
  assert.match(x.map, /map\?q=object/);
});

test("an input question names who enters what", () => {
  const x = explainQuestion(data, uc, { key: "input:title@s1", kind: "input", anchor: "s1", question: "title empty, out of range or malformed" });
  assert.equal(text(x.situation), "At step 1 (Open the list, tap Archive), Sam enters the title. What if it is empty, too long, or not valid?");
});

test("a question it cannot read falls back to the model's words", () => {
  const x = explainQuestion(data, uc, { key: "odd:thing", kind: "odd", question: "Something new?" });
  assert.deepEqual(x.situation, ["Something new?"]);
});

test("an object question reads its facts (gen, type, from, to, causes), not its words", () => {
  const x = explainQuestion(data, uc, { key: "object:list:archived>deleted", kind: "object", anchor: "s1", question: "anything", gen: "while-held", type: "list", from: "archived", to: "deleted", causes: ["timer"] });
  assert.equal(text(x.situation), "After step 1 (Open the list, tap Archive), the list is archived. While this use case goes on, a timer can move it to deleted. What happens then?");
  const y = explainQuestion(data, uc, { key: "object:list:open", kind: "object", question: "x", gen: "not-yet", type: "list", from: "archived", to: "open" });
  assert.equal(text(y.situation), "This use case expects the list to be archived when it starts. It may still be open. What then?");
});
