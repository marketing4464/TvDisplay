import { test } from "node:test";
import assert from "node:assert/strict";
import { START, MIDNIGHT, END, phase, fallbackText, regularFeed, PROMO } from "../nye-2027.js";
import { GET } from "../api/venue-clock.js";

test("the TV Hub player restores the appropriate feed for every assigned TV", () => {
  assert.equal(regularFeed("?tv=6"), "https://onpar-kitchen-board.vercel.app/board");
  assert.equal(regularFeed("?tv=7"), "https://onparwaitlist.com/view");
  assert.equal(regularFeed(""), PROMO);
  for (const tv of [4,5,9,12,13,15,16,18]) assert.equal(regularFeed("?tv=" + tv), PROMO);
  assert.equal(regularFeed("?tv=https://example.com"), PROMO);
});
test("the TV override is confined to NYE 2026 Eastern", () => {
  assert.equal(PROMO, "/#/player/screen-dz8x0ld1");
  assert.equal(START, Date.UTC(2027, 0, 1, 4, 55));
  assert.equal(MIDNIGHT, Date.UTC(2027, 0, 1, 5, 0));
  assert.equal(END, Date.UTC(2027, 0, 1, 5, 5));
  assert.equal(phase(START-1), "standby");
  assert.equal(phase(START), "countdown");
  assert.equal(phase(MIDNIGHT-1), "countdown");
  assert.equal(phase(MIDNIGHT), "celebration");
  assert.equal(phase(END-1), "celebration");
  assert.equal(phase(END), "finished");
  assert.equal(phase(END+7*86400000), "finished");
});
test("clock graphic matches the movie through rollovers and delayed joins", () => {
  for (let f = 0; f < 18000; f++) {
    const n = 300 - Math.floor(f / 30);
    const value = n <= 0 ? "2027" : n <= 60 ? String(n) : new Date(n*1000).toISOString().slice(15,19);
    assert.equal(fallbackText(START + f*1000/30)[0], value);
  }
});
test("the shared time signal cannot be cached", async () => {
  const t = Date.now();
  const response = GET();
  assert.match(response.headers.get("cache-control"), /no-store/);
  const { now } = await response.json();
  assert.ok(now >= t && now <= Date.now());
});
