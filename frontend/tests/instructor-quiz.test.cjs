const { test } = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const fs = require("node:fs");
require.extensions[".ts"] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, filename,
);
const { createQuizDraft, questionWarning, validateQuizDraft, validPoints } = require("../src/lib/instructor-quiz.ts");

test("a question card shows one specific warning while an incomplete quiz remains editable", () => {
  const quiz = createQuizDraft("course", {kind:"course"});
  const q = quiz.questions[0];
  quiz.title = "Networks";
  assert.equal(questionWarning(q), "Missing question text");
  q.prompt = "TCP?";
  for (let i = 0; i < 4; i++) {
    assert.equal(questionWarning(q), "Missing text for option " + "ABCD"[i]);
    q.options[i] = String(i);
  }
  assert.equal(questionWarning(q), "No correct answer selected");
  q.correctOptionIndex = 1;
  q.options[1] = "";
  assert.equal(questionWarning(q), "The correct answer is empty");
  q.options[1] = "Reliable";
  q.points = "-1";
  assert.equal(questionWarning(q), "Invalid points");
  assert.ok(validateQuizDraft(quiz)[q.id + "-points"]);
  q.points = "0";
  assert.equal(questionWarning(q), "");
  assert.deepEqual(validateQuizDraft(quiz), {});
});

test("points fit PostgreSQL numeric(8,2)", () => {
  for (const value of ["0", "0.01", "2.50", "999999.99"]) assert.ok(validPoints(value));
  for (const value of ["", "-1", "Infinity", "0.001", "1000000"]) assert.ok(!validPoints(value));
});
