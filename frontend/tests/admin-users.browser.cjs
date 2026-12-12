// Start the local frontend, then run: node tests/admin-users.browser.cjs
// CHROME_PATH may point to any Chromium-based browser.
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const assert = require("node:assert/strict");

function mockAdminApi() {
  const nativeFetch = window.fetch;
  const user = { id: "test-student", fullName: "Test Student", email: "student@example.test", role: "student", avatarUrl: null, createdAt: "2026-01-01T00:00:00Z" };
  window.listStatus = 401;
  let releaseList;
  const listReady = new Promise(resolve => { releaseList = resolve; });
  window.releaseMockList = releaseList;
  let patches = 0;
  window.fetch = async (input, init = {}) => {
    const url = new URL(input instanceof Request ? input.url : input, location.href);
    const method = init.method || (input instanceof Request ? input.method : "GET");
    if (url.pathname === "/api/v1/auth/me" && method === "GET") return Response.json({ user: { id: "test-admin", fullName: "Test Admin", email: "admin@example.test", role: "admin" } });
    if (url.pathname === "/api/v1/users" && method === "GET") {
      if (!url.searchParams.has("search")) {
        await listReady;
        const status = window.listStatus;
        if (status >= 400) {
          return Response.json({ message: "Test server error" }, { status });
        }
      }
      const data = url.searchParams.has("search") ? [user] : [];
      return Response.json({ success:true, data, meta:{page:1, limit:10, total:data.length, totalPages:1, hasNextPage:false, hasPreviousPage:false} });
    }
    if (url.pathname === "/api/v1/users/" + user.id && method === "GET") return Response.json({success:true, data:user});
    if (url.pathname === "/api/v1/users/" + user.id + "/role" && method === "PATCH") {
      const {role} = JSON.parse(init.body);
      if (++patches === 1) return Response.json({success:true, data:{...user, id:"wrong-id"}});
      await new Promise(resolve => { window.completeMockPatch = resolve; });
      user.role = role;
      return Response.json({success:true, data:user});
    }
    if (method !== "GET" || url.pathname.startsWith("/api/")) throw Error("Unexpected request in Admin test");
    return nativeFetch(input, init);
  };
}

async function exerciseAdmin() {
  const visibleText = () => document.body.innerText;
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const wait = async (predicate, label) => {
    for (let i = 0; i < 250; i++) {
      if (predicate()) return;
      await new Promise(resolve => setTimeout(resolve, 80));
    }
    throw Error("Timed out waiting for " + label);
  };
  const button = text => [...document.querySelectorAll("button")].find(b => b.textContent.trim() === text && b.getClientRects().length && !b.disabled);
  const click = async text => { await wait(() => button(text), text); button(text).click(); };
  const expectText = text => wait(() => visibleText().includes(text), text);
  await expectText("Loading users");
  window.releaseMockList();
  await expectText("Your session is missing or expired");
  check(!button("Reset Changes"), "Demo reset on Users");
  window.listStatus = 403;
  await click("Retry");
  await expectText("Admin access is required");
  window.listStatus = 500;
  await click("Retry");
  await expectText("Test server error");
  window.listStatus = 200;
  await click("Retry");
  await expectText("No users found");
  const search = document.querySelector("#user-search");
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(search, "student");
  search.dispatchEvent(new Event("input", { bubbles:true }));
  await click("View Details");
  await wait(() => document.querySelector("#user-detail-role"), "detail role selector");
  const select = document.querySelector("#user-detail-role");
  select.value = "instructor";
  select.dispatchEvent(new Event("change", {bubbles:true}));
  await click("Change role");
  await click("Confirm role change");
  await expectText("unexpected format");
  check(!visibleText().includes("Role updated on the server"), "Invalid success response accepted");
  await click("Retry update");
  await expectText("Updating role");
  check(!visibleText().includes("Role updated on the server"), "Premature success");
  window.completeMockPatch();
  await expectText("Role updated on the server.");
  const dialog = document.querySelector("dialog[open]").getBoundingClientRect();
  check(dialog.left >= 0 && dialog.right <= innerWidth, "User details exceeds viewport");
  await click("Close");
  await expectText("instructor");
  for (const route of ["/admin", "/admin/courses", "/admin/reports", "/admin/logs"]) {
    document.querySelector('nav[aria-label="Admin navigation"] a[href="' + route + '"]').click();
    await wait(() => location.pathname === route && button("Reset Changes") && !document.querySelector("#user-search"), route);
    await click("Reset Changes");
    await expectText("Reset all frontend changes?");
    await click("Cancel");
    await wait(() => !document.querySelector("dialog[open]"), "reset dismissed");
  }
  const events = document.querySelector("table");
  check(events && !events.innerText.includes("Test Student"), "Mock role update leaked into demo audit events");
  document.querySelector('nav[aria-label="Admin navigation"] a[href="/admin/users"]').click();
  await wait(() => document.querySelector("#user-search"), "Users after demo navigation");
  check(!button("Reset Changes"), "Reset leaked after navigation");
}
async function main() {
  const profile = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "edupulse-admin-test-"));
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
    await call("Page.addScriptToEvaluateOnNewDocument", {source: "(" + mockAdminApi + ")()"});
    for (const width of [1280, 390]) {
      await call("Emulation.setDeviceMetricsOverride", {width, height:850, deviceScaleFactor:1, mobile:false});
      await call("Page.navigate", {url:"http://localhost:3000/admin/users"});
      const result = await call("Runtime.evaluate", {expression:"(" + exerciseAdmin + ")()", awaitPromise:true, returnByValue:true});
      assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description);
      console.log(width + "px: Admin Users and four demo routes passed");
    }
  } finally {
    socket?.close();
    browser.kill();
    await delay(500);
    fs.rmSync(profile, {recursive:true, force:true, maxRetries:5, retryDelay:200});
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
