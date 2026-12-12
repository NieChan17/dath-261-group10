const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, filename,
);
const { setCoursePublication } = require("../src/lib/api/instructor-courses.ts");
const { ApiError } = require("../src/lib/api.ts");
const id = "b570a9dc-3595-4bf7-9854-5d77a1de5dab";

for (const isPublished of [true, false]) {
  test(`confirms ${isPublished ? "publish" : "unpublish"} from the updated database row`, async t => {
    const fetch = t.mock.method(global, "fetch", async (url, options) => {
      assert.equal(new URL(url, "http://localhost").pathname, `/api/v1/courses/${id}`);
      assert.equal(options.method, "PUT");
      assert.equal(options.credentials, "include");
      assert.equal(options.headers["Content-Type"], "application/json");
      assert.deepEqual(JSON.parse(options.body), { isPublished });
      return Response.json({ success: true, data: { id, is_published: isPublished } });
    });
    assert.deepEqual(await setCoursePublication(id, isPublished), { id, isPublished });
    assert.equal(fetch.mock.callCount(), 1);
  });
}

test("invalid input never sends a request", async t => {
  const fetch = t.mock.method(global, "fetch", () => assert.fail("Unexpected request"));
  for (const invalid of ["", "course-1", id + "/publish"]) {
    await assert.rejects(setCoursePublication(invalid, true), /server course ID/);
  }
  await assert.rejects(setCoursePublication(id, "false"), /boolean/);
  assert.equal(fetch.mock.callCount(), 0);
});

test("rejects incomplete, conflicting and catalog-shaped confirmations", async t => {
  const bodies = [
    null, {}, { success: true, data: null },
    { success: false, data: { id, is_published: false } },
    { success: true, data: { id: "622bf21e-947d-4c59-835b-524fc331bba0", is_published: false } },
    { success: true, data: { id, isPublished: false } },
    { success: true, data: { id, is_published: "false" } },
    { success: true, data: { id, is_published: true } },
  ];
  let index = 0;
  const fetch = t.mock.method(global, "fetch", () => Response.json(bodies[index++]));
  for (const _ of bodies) await assert.rejects(setCoursePublication(id, false), /did not confirm/);
  assert.equal(fetch.mock.callCount(), bodies.length);
});

for (const status of [400, 401, 403, 404]) {
  test(`preserves HTTP ${status} without retrying`, async t => {
    const fetch = t.mock.method(global, "fetch", () => Response.json({message: "Request rejected"}, {status}));
    await assert.rejects(setCoursePublication(id, true), error =>
      error instanceof ApiError && error.status === status && error.message === "Request rejected");
    assert.equal(fetch.mock.callCount(), 1);
  });
}

test("propagates a network failure without resending the update", async t => {
  const failure = new TypeError("Network offline");
  const fetch = t.mock.method(global, "fetch", async () => { throw failure; });
  await assert.rejects(setCoursePublication(id, false), error => error === failure);
  assert.equal(fetch.mock.callCount(), 1);
});
