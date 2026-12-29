import { getCache } from "@vercel/functions";

const cache = getCache({ namespace: "signaldeck-preview-v1" });
const WATCH_MS = 14000;
const FRESH_MS = 8000;
const MAX_BODY = 36000;
const screenPattern = /^screen-[a-z0-9_-]{1,64}$/i;
const tvPattern = /^tv-(?:[1-9]|1\d|2[0-5])$/;
const states = ["image", "playing", "paused", "buffering", "ended", "error", "slide", "loading", "empty"];

function reply(body, status = 200, headers = {}) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

async function watching() {
  const entries = await cache.get("watching") || [];
  return entries.filter(({ until }) => until > Date.now());
}

// All players at a venue can share this tiny, short-lived list of requested screens.
// Never cache the frames themselves on the CDN.
export async function GET() {
  const requested = await watching();
  return reply({ screens: requested.map(({ screen, device }) => ({ screen, device })) }, 200, {
    "Cache-Control": "public, max-age=0, must-revalidate",
    "Vercel-CDN-Cache-Control": "public, s-maxage=7",
  });
}

function validFrame(body) {
  return typeof body.device === "string" && /^[a-z0-9-]{8,48}$/i.test(body.device)
    && typeof body.source === "string" && screenPattern.test(body.source)
    && typeof body.asset === "string" && /^[a-z0-9_-]{0,90}$/i.test(body.asset)
    && states.includes(body.state)
    && Number.isFinite(body.position) && body.position >= 0
    && typeof body.jpeg === "string" && (body.jpeg === "" || /^\/9j\/[A-Za-z0-9+/]+=*$/.test(body.jpeg));
}

export async function POST(request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin ||
      !request.headers.get("content-type")?.startsWith("application/json")) {
    return reply({ error: "Same-origin JSON required" }, 403);
  }
  if (Number(request.headers.get("content-length")) > MAX_BODY) return reply({}, 413);
  const raw = await request.text();
  if (raw.length > MAX_BODY) return reply({}, 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return reply({}, 400);
  }
  const screen = body?.screen;
  const isWatch = body.action === "watch";
  if (typeof screen !== "string" || !(screenPattern.test(screen) || (!isWatch && tvPattern.test(screen)))) {
    return reply({}, 400);
  }
  if (!isWatch && (body.action !== "frame" || !validFrame(body))) return reply({}, 400);

  const requested = await watching();
  const key = "frame:" + screen;
  const lease = requested.find((entry) => entry.screen === screen);
  if (isWatch) {
    const tv = Number.isInteger(body.tv) && body.tv >= 1 && body.tv <= 25 ? "tv-" + body.tv : "";
    const recent = async (id) => {
      const frame = await cache.get("frame:" + id);
      return frame && Date.now() - frame.at < FRESH_MS ? frame : null;
    };
    const exact = tv && await recent(tv);
    const shared = !exact && await recent(screen);
    const frame = exact || shared;
    const now = Date.now();
    const update = (id, device) => {
      const existing = requested.find((entry) => entry.screen === id);
      if (existing && existing.until > now + 7000 && existing.device === device) return false;
      if (existing) requested.splice(requested.indexOf(existing), 1);
      requested.push({ screen: id, device, until: now + WATCH_MS });
      return true;
    };
    const changed = tv && update(tv, exact?.device);
    if ((!exact && update(screen, shared?.device)) || changed) {
      await cache.set("watching", requested.slice(-24), { ttl: 16 });
    }
    if (!frame) return reply({ frame: null });
    return reply({ frame: {
      ...frame, exact: Boolean(exact), age: Math.max(0, now - frame.at),
      jpeg: frame.at === body.since && frame.device === body.device ? null : frame.jpeg,
    } });
  }

  // Only one player supplies a shared preview, even when many TVs use the same URL.
  if (!lease || (lease.device && lease.device !== body.device)) return reply({ watching: false });
  const { source, device, asset, state, position, jpeg } = body;
  if (screenPattern.test(screen) && screen !== source) return reply({}, 400);
  const prior = await cache.get(key);
  if (prior && prior.device !== device && Date.now() - prior.at < FRESH_MS) {
    return reply({ watching: false });
  }
  await cache.set(key, { source, device, asset, state, position, jpeg, at: Date.now() }, { ttl: 9 });
  return reply({ watching: true });
}
