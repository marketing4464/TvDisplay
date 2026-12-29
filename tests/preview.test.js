import test from "node:test";
import assert from "node:assert/strict";
import { GET, POST } from "../api/preview.js";

const origin = "https://example.test";
const screen = "screen-example";
const watch = { action: "watch", screen, tv: 4 };
const frame = {
  action: "frame", screen, source: screen, device: "device-123", asset: "asset-test",
  state: "playing", position: 12.5, jpeg: "/9j/AAAA",
};

function send(body, from = origin) {
  return POST(new Request(origin + "/api/preview", {
    method: "POST", headers: { "Content-Type": "application/json", Origin: from },
    body: JSON.stringify(body),
  }));
}

test("reject cross-origin posts, malformed frames, arbitrary content and oversized bodies", async () => {
  assert.equal((await send(watch, "https://other.test")).status, 403);
  assert.equal((await send({ ...watch, screen: "tv-4" })).status, 400);
  assert.equal((await send({ ...frame, jpeg: "http://example.test" })).status, 400);
  assert.equal((await send({ ...frame, jpeg: "x".repeat(36000) })).status, 413);
  assert.equal((await send({ ...frame, state: "other" })).status, 400);
});

test("demand, exact player precedence, conditional frames and expiration", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1700000000000 });
  const request = async (payload) => (await send(payload)).json();
  assert.deepEqual(await request(frame), { watching: false });
  assert.deepEqual(await request(watch), { frame: null });
  assert.deepEqual((await (await GET()).json()).screens.map(item => item.screen), ["tv-4", screen]);
  assert.deepEqual(await request(frame), { watching: true });
  const shared = (await request(watch)).frame;
  assert.equal(shared.exact, false);
  assert.equal(shared.jpeg, frame.jpeg);
  assert.equal((await request({ ...watch, since: shared.at, device: frame.device })).frame.jpeg, null);
  assert.deepEqual(await request({ ...frame, device: "device-other" }), { watching: false });
  t.mock.timers.tick(500);
  const numbered = { ...frame, screen: "tv-4", device: "tv-4-browser", source: "screen-different" };
  assert.deepEqual(await request(numbered), { watching: true });
  const exact = (await request(watch)).frame;
  assert.equal(exact.exact, true);
  assert.equal(exact.source, numbered.source);
  assert.equal((await request({ ...watch, tv: 5 })).frame.device, frame.device);
  t.mock.timers.tick(8001);
  assert.deepEqual(await request(watch), { frame: null });
  t.mock.timers.tick(16000);
  assert.deepEqual(await request(numbered), { watching: false });
  assert.deepEqual((await (await GET()).json()).screens, []);
});
