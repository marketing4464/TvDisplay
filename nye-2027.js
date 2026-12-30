// Only URLs explicitly sent through TV Hub run this event. Leave the original
// SignalDeck player, board sites and recurring playlists unchanged.
export const PROMO = "/#/player/screen-dz8x0ld1";
export function regularFeed(search) {
  // Fixed destinations from the venue TV map. Never accept a redirect URL.
  const tv = new URLSearchParams(search).get("tv");
  if (tv === "6") return "https://onpar-kitchen-board.vercel.app/board";
  if (tv === "7") return "https://onparwaitlist.com/view";
  return PROMO;
}
export const MEDIA = "https://fkwkmsorbvyjzsu8.public.blob.vercel-storage.com/media/on-par-nye-2027-15min-optimized-1798659332004-silent.mp4";
export const START = Date.parse("2026-12-31T23:50:00-05:00");
export const MIDNIGHT = Date.parse("2027-01-01T00:00:00-05:00");
export const END = Date.parse("2027-01-01T00:05:00-05:00");
const MEDIA_BYTES = 214642996;
const CACHE = "promo-nye-2027";
const ADVANCE = 2 * 60 * 60 * 1000;

export function phase(now) {
  if (now < START) return "standby";
  if (now < MIDNIGHT) return "countdown";
  if (now < END) return "celebration";
  return "finished";
}

export function fallbackText(now) {
  const left = Math.ceil((MIDNIGHT - now) / 1000);
  if (left <= 0) return ["2027", "HAPPY NEW YEAR"];
  if (left <= 60) return [String(left), left === 1 ? "SECOND TO MIDNIGHT" : "SECONDS TO MIDNIGHT"];
  return [Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0"), "UNTIL MIDNIGHT"];
}

async function serverOffset() {
  // Use the lowest latency sample. A bad network must never block local playout.
  let best = 1500, offset;
  for (let i = 0; i < 3; i++) {
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 2500);
    try {
      const sent = Date.now();
      const response = await fetch("/api/venue-clock", { cache: "no-store", signal: abort.signal });
      if (!response.ok) continue;
      const { now } = await response.json();
      const elapsed = Date.now() - sent;
      if (Number.isFinite(now) && elapsed >= 0 && elapsed < best) {
        best = elapsed;
        offset = now - sent - elapsed / 2;
      }
    } catch { /* retain the last good offset */ }
    finally { clearTimeout(timeout); }
  }
  return offset;
}

function start() {
  // The short setup diagnostic can confirm which schedule a TV actually loaded.
  document.body.dataset.eventStart = String(START);
  document.body.dataset.eventBytes = String(MEDIA_BYTES);
  const feed = document.querySelector("iframe");
  const ordinary = regularFeed(location.search);
  const show = document.querySelector("main");
  const video = show.querySelector("video");
  const digits = show.querySelector("strong");
  const label = show.querySelector("span");
  const prefetchAt = START - ADVANCE + Math.random() * 10 * 60 * 1000;
  let offset = 0, calibrated = false, nextSync = 0, syncing = false, done = false;
  let timer, objectUrl, downloading = false, nextWarm = 0, nextRetry = 0, warmStarted = 0;
  let lastTime = -1, progressed = 0, lastSeek = 0, lastSecond;
  const clock = () => Date.now() + offset;
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;

  function regular(on) {
    if (on && !feed.hasAttribute("src")) feed.src = ordinary;
    if (!on && feed.hasAttribute("src")) feed.removeAttribute("src");
  }

  async function warm() {
    downloading = true;
    warmStarted = clock();
    try {
      // Some kiosk profiles refuse large persistent writes. Keep the downloaded
      // Blob playable for this session even when the disk cache is unavailable.
      const store = await window.caches?.open(CACHE).catch(() => null);
      const cached = await store?.match(MEDIA).catch(() => null);
      if (!cached && clock() >= START - 60000) return;
      const response = cached || await fetch(MEDIA);
      if (response.status !== 200) throw new Error("Incomplete media response");
      const blob = await response.blob();
      if (blob.size !== MEDIA_BYTES) {
        if (cached) await store.delete(MEDIA);
        return;
      }
      if (done || video.src) return;
      objectUrl = URL.createObjectURL(blob);
      video.src = objectUrl;
      video.load();
      if (!cached && store) await store.put(MEDIA, new Response(blob));
    } catch { /* stream the MP4 directly if the device has no room for a local copy */ }
    finally {
      downloading = false;
      if (!done && !video.src && clock() >= START - 45000 && clock() < END) direct();
    }
  }

  function direct() {
    video.src = MEDIA;
    video.load();
  }

  function play(now) {
    const target = (now - START) / 1000;
    const second = Math.floor(target);
    if (second !== lastSecond) {
      lastSecond = second;
      [digits.textContent, label.textContent] = fallbackText(now);
    }
    if (video.readyState < 1 || video.error) {
      video.hidden = true;
      return;
    }
    const drift = Math.abs(video.currentTime - target);
    if (!video.seeking && drift > .22 && now - lastSeek > 800) {
      lastSeek = now;
      video.currentTime = target;
    }
    if (video.paused && !video.ended && now >= nextRetry) {
      nextRetry = now + 800;
      video.play().catch(() => { video.hidden = true; });
    }
    if (lastTime !== video.currentTime && !video.seeking) {
      progressed = now;
      lastTime = video.currentTime;
    }
    // Keep the clock-based graphic visible while buffering or joining mid-show.
    video.hidden = video.readyState < 2 || drift > .45 || video.seeking || now - progressed > 550;
  }

  function finish() {
    done = true;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", tick);
    window.removeEventListener("pageshow", tick);
    video.pause();
    video.removeAttribute("src");
    video.load();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    if ("caches" in window) caches.delete(CACHE).catch(() => {});
    show.hidden = true;
    document.body.dataset.phase = "finished";
    if (!feed.hasAttribute("src")) location.replace(ordinary);
  }

  function tick() {
    if (done) return;
    clearTimeout(timer);
    const now = clock();
    if (!syncing && now >= nextSync && (now < END || !calibrated)) {
      syncing = true;
      serverOffset().then((result) => {
        if (result !== undefined) offset = result;
        calibrated = true;
        syncing = false;
        nextSync = clock() + (clock() >= START - 180000 ? 60000 : 1800000);
        tick();
      });
    }
    const status = phase(now);
    if (status === "finished") {
      if (calibrated) finish();
      else timer = setTimeout(tick, 500);
      return;
    }
    document.body.dataset.phase = status;
    // Hold the regular player until start, then release its decoder. Load it
    // again behind the show after its normal 12:01:30 AM daily refresh time.
    regular(now < START || now >= END - 30000);
    const live = now >= START;
    if (now >= prefetchAt && !video.src && !downloading && now >= nextWarm) {
      nextWarm = now + 300000;
      warm();
    }
    if (!video.src && now >= START - 45000 && (!downloading || now - warmStarted > 1500)) direct();
    if (video.error && now >= nextRetry) {
      nextRetry = now + 5000;
      direct();
    }
    show.hidden = !live;
    if (live) play(now);
    const delay = live ? Math.min(80, END - now) : Math.min(15000, START - now);
    timer = setTimeout(tick, Math.max(1, delay));
  }
  window.addEventListener("pageshow", tick);
  document.addEventListener("visibilitychange", tick);
  tick();
}
if (typeof document !== "undefined") start();
