// Start the local frontend, then run: node tests/instructor-quiz.browser.cjs
// CHROME_PATH may point to any Chromium-based browser.
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const assert = require("node:assert/strict");

async function exerciseEditor() {
  const wait = async predicate => {
    for (let n = 0; n < 150; n++) {
      if (predicate()) return;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw Error("Timed out: " + predicate + " at " + location.pathname);
  };
  const check = (condition, message) => { if (!condition) throw Error(message); };
  const button = text => [...document.querySelectorAll("button")].find(b => b.textContent.trim() === text && b.getClientRects().length);
  const click = async element => {
    check(element, "Missing action");
    element.click();
    await new Promise(resolve => setTimeout(resolve, 35));
  };
  const clickButton = async text => { await wait(() => button(text)); await click(button(text)); };
  const fill = async (element, value) => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value").set.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 35));
  };
  const cards = () => [...document.querySelectorAll("#quiz-questions [aria-pressed]")];
  const form = () => document.querySelector('[data-component="QuestionBuilder"]');
  const field = suffix => form().querySelector('[id$="-' + suffix + '"]');
  const questionId = () => form().dataset.questionId;
  const add = () => clickButton("Add Question");
  const apply = () => clickButton("Apply to All Questions");
  await wait(() => document.querySelector('button[aria-label="Add course quiz"]:enabled'));
  await click(document.querySelector('button[aria-label="Add course quiz"]'));
  await wait(() => location.search.includes("quiz=") && form());
  const first = questionId();
  check(cards()[0].textContent.includes("Missing question text"), "Empty question warning");
  await fill(field("prompt"), "TCP?");
  for (const [i, value] of ["One","Two","Three","Four"].entries()) await fill(field("options-" + i), value);
  check(cards()[0].textContent.includes("No correct answer selected"), "Missing correct answer");
  await click(field("correct-2"));
  await fill(field("points"), "2.5");
  await add();
  const second = questionId();
  check(second !== first && field("points").value === "1", "New selected question");
  await click(cards()[0]);
  check(field("prompt").value === "TCP?" && field("options-2").value === "Three" && field("correct-2").checked, "Retained answers");
  window.confirm = () => false;
  let backPrompted = false;
  window.confirm = () => { backPrompted = true; return false; };
  history.back();
  await wait(() => backPrompted && location.search.includes("quiz=") && questionId() === first);
  await apply();
  await click(cards()[1]);
  check(field("points").value === "1", "Cancelled bulk points");
  await click(cards()[0]);
  window.confirm = () => true;
  await apply();
  await click(cards()[1]);
  check(field("points").value === "2.5", "Applied points");
  await fill(field("points"), "4");
  await add();
  check(field("points").value === "2.5", "New default");
  await click(cards()[0]);
  const rows = document.querySelectorAll("#quiz-questions li");
  const dataTransfer = new DataTransfer();
  rows[0].querySelector("[draggable]").dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer }));
  rows[1].dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer }));
  await wait(() => cards()[1].getAttribute("aria-pressed") === "true");
  check(questionId() === first && field("points").value === "2.5", "Drag retained selection and points");
  await clickButton("Delete Question");
  await clickButton("Keep Editing");
  check(cards().length === 3, "Delete cancellation");
  await clickButton("Delete Question");
  await clickButton("Remove Question");
  check(cards().length === 2 && questionId() !== first, "Confirmed delete and adjacent selection");
  await clickButton("Save Question");
  await clickButton("Back to Course");
  await wait(() => !location.search.includes("quiz=") && button("Edit Quiz"));
  await clickButton("Edit Quiz");
  await wait(() => form() && cards().length === 2);
  check(questionId() === second && field("points").value === "4", "Reopened incomplete course draft");
  await clickButton("Delete Question");
  await clickButton("Remove Question");
  await clickButton("Delete Question");
  await clickButton("Remove Question");
  check(!form() && cards().length === 0, "Empty quiz after final deletion");
  await add();
  check(field("points").value === "2.5", "Default survives reopening and final deletion");
  const editor = document.querySelector('[data-component="QuizEditor"]');
  const overflowing = [...editor.querySelectorAll("*")].filter(el => el.getBoundingClientRect().right > window.innerWidth + 1);
  check(!overflowing.length, "Editor overflow: " + overflowing.slice(0, 4).map(el => el.className).join(", "));
  const outside = [...document.querySelectorAll("body *")].find(el => el.getBoundingClientRect().right > window.innerWidth + 1);
  return (outside ? "Outside editor: " + outside.tagName + "." + outside.className + "; " : "") + "PASS course navigation, selection, answers, validation, points, reorder, removal and draft save";
}

async function main() {
  const profile = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "edupulse-quiz-test-"));
  const browser = spawn(process.env.CHROME_PATH || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    ["--headless", "--remote-debugging-port=0", "--no-first-run", "--user-data-dir=" + profile, "about:blank"], { stdio: "ignore", windowsHide: true });
  let socket;
  try {
    const portFile = path.join(profile, "DevToolsActivePort");
    for (let n = 0; n < 100 && !fs.existsSync(portFile); n++) await delay(100);
    const port = fs.readFileSync(portFile, "utf8").split("\n")[0].trim();
    const tabs = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json();
    socket = new WebSocket(tabs.find(t => t.type === "page").webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    const pending = new Map();
    let id = 0;
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.method === "Page.javascriptDialogOpening" && message.params.type === "beforeunload") {
        void call("Page.handleJavaScriptDialog", { accept: true });
      }
      if (pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); }
    };
    const call = async (method, params) => {
      const seq = ++id;
      const response = new Promise(resolve => pending.set(seq, resolve));
      socket.send(JSON.stringify({ method, params, id: seq }));
      const message = await response;
      assert.ok(!message.error, JSON.stringify(message.error));
      return message.result;
    };
    await call("Page.enable", {});
    await call("Page.addScriptToEvaluateOnNewDocument", { source: `
      const realFetch = window.fetch;
      window.fetch = (url, init) => {
        if (String(url).endsWith('/auth/me')) return Promise.resolve(Response.json({user:{id:'fixture',role:'instructor'}}));
        if ((init?.method || 'GET') !== 'GET') throw Error('Writes disabled in UI tests');
        return realFetch(url, init);
      };` });
    for (const width of [1280, 390]) {
    await call("Emulation.setDeviceMetricsOverride", {width, height:850, deviceScaleFactor:1, mobile:false});
    await call("Page.navigate", {url:"http://localhost:3000/instructor/courses/data-structures-and-algorithms/edit"});
    const result = await call("Runtime.evaluate", {expression:"(" + exerciseEditor + ")()", awaitPromise:true, returnByValue:true});
    assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description);
    const evaluate = async expression => {
      const response = await call("Runtime.evaluate", { expression, returnByValue: true });
      assert.ok(!response.exceptionDetails, response.exceptionDetails?.exception?.description);
      return response.result.value;
    };
    const selector = 'document.querySelector("[data-component=QuestionBuilder] input[id$=-points]")';
    await delay(250);
    const before = await evaluate(`(() => {
      const input = ${selector};
      input.scrollIntoView({ block: "center" });
      input.focus({ preventScroll: true });
      input.select();
      const box = input.getBoundingClientRect();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width, scroll: scrollY };
    })()`);
    assert.ok(before.width >= 70 && before.width <= 76);
    await call("Input.insertText", { text: "3.50" });
    await call("Input.dispatchMouseEvent", { type: "mouseWheel", x: before.x, y: before.y, deltaX: 0, deltaY: 120 });
    await delay(250);
    assert.equal(await evaluate(selector + ".value"), "3.50");
    assert.equal(await evaluate("document.activeElement === " + selector), true);
    assert.ok(await evaluate("scrollY") > before.scroll, "Wheel still scrolls the page");
    await evaluate(selector + ".blur()");
    assert.equal(await evaluate(selector + ".value"), "3.50");
    console.log(width + "px: " + result.result.value);
    }
  } finally {
    socket?.close();
    browser.kill();
    await delay(500);
    fs.rmSync(profile, {recursive:true, force:true, maxRetries:5, retryDelay:200});
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
