// Isolated, date-limited rehearsal of the NYE scheduler. This page is only sent to TV 4.
// Play video seconds 570–630, and resume the production NYE player, including its scheduled show.
const ordinary = "/nye-2027";
const restore = "/nye-2027?tv=4&view=full&v=opt";
const at = new URLSearchParams(location.search).get("at") || "";
const valid = new URLSearchParams(location.search).get("tv") === "4" && Number(at)<150000 && /^(?:[01][0-9]|2[0-3])[0-5][0-9][0-5][0-9]$/.test(at);
const START = valid ? Date.parse("2026-12-31T" + at.slice(0,2) + ":" + at.slice(2,4) + ":" + at.slice(4) + "-05:00") : 0;
const MIDNIGHT = START + 30000;
const END = START + 60000;
const CUE = 570;
// For the three-scroll rehearsal, separate the 2027 transition from
// restarting the regular feed. Live NYE programming is independent.
const threeCues = new URLSearchParams(location.search).get("cues") === "3";
const PRELOAD = END - (threeCues ? 10000 : 30000);
export const MEDIA = "https://fkwkmsorbvyjzsu8.public.blob.vercel-storage.com/media/on-par-nye-2027-15min-optimized-1798659332004-silent.mp4";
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
  const feed = document.querySelector("iframe");

  const show = document.querySelector("main");
  const video = show.querySelector("video");
  const digits = show.querySelector("strong");
  const label = show.querySelector("span");

  let offset = 0, calibrated = false, nextSync = 0, syncing = false, done = false;
  let timer, nextRetry = 0;
  let lastTime = -1, progressed = 0, lastSeek = 0, lastSecond;
  const clock = () => Date.now() + offset;
  let filled, drops = 0, lastDrop = -1, lastFull = -1;
  function measure() {
    const t = clock() - START;
    if (!threeCues || t < 0 || t >= 60000) return;
    const fits = Math.abs(innerHeight - screen.height) <= 1 && Math.abs(innerWidth - screen.width) <= 1;
    if (fits !== filled) {
      if (fits) lastFull = Math.round(t / 100);
      else if (filled) { drops++; lastDrop = Math.round(t / 100); }
      filled = fits;
    }
  }
  if (threeCues) window.addEventListener("resize", measure);
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;

  function regular(on) {
    if (on && !feed.hasAttribute("src")) feed.src = ordinary;
    if (!on && feed.hasAttribute("src")) feed.removeAttribute("src");
  }

  function direct() {
    video.onloadedmetadata = () => {
      if (!done && clock() < START) video.currentTime = CUE;
    };
    video.src = MEDIA;
    video.load();
  }

  function play(now) {
    const target = CUE + (now - START) / 1000;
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
    show.hidden = true;
    document.body.dataset.phase = "finished";
    if (!feed.hasAttribute("src")) location.replace(restore);
    else {
      report();
      setTimeout(() => { clearInterval(reporter); location.replace(restore); }, 12000);
    }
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
    // Preload the production player during the celebration.
    regular(now < START || now >= PRELOAD);
    const live = now >= START;
    if (!video.src) direct();
    if (video.error && now >= nextRetry) {
      nextRetry = now + 5000;
      direct();
    }
    show.hidden = !live;
    if (live) { measure(); play(now); }
    const delay = live ? Math.min(80, END - now) : Math.min(15000, START - now);
    timer = setTimeout(tick, Math.max(1, delay));
  }
  // Send only playback status to the existing short-lived signage preview service.
  const key = "screen-nye4-" + at;
  const device = "trial4-" + Math.random().toString(36).slice(2);
  let pending = false;
  async function report() {
    if (pending) return;
    const status = document.body.dataset.phase;
    if (!status) return;
    let asset = status;
    let playing = false;
    if (!show.hidden) {
      playing = !video.hidden && !video.paused && !video.seeking && video.readyState >= 2;
      asset += playing ? "-playing" : "-fallback";
      asset += video.muted ? "-muted" : "-unmuted";
    } else {
      let visible = false;
      try {
        const stage = feed.contentDocument?.querySelector("iframe")?.contentDocument?.querySelector("#playerStage");
        const item = stage?.firstElementChild;
        visible = Boolean(item && (item.naturalWidth || item.videoWidth || item.dataset.asset && item.textContent));
      } catch {}
      asset += visible ? "-promos" : "-loading";
      if (!done && video.readyState >= 2 && !video.seeking && Math.abs(video.currentTime-CUE) < .25) asset += "-cued";
    }
    const box = (show.hidden ? feed : video.hidden ? show : video).getBoundingClientRect();
    const fills = box.x === 0 && box.y === 0 && box.width === innerWidth && box.height === innerHeight;
    asset += "-screen" + screen.width + "x" + screen.height + "-view" + innerWidth + "x" + innerHeight;
    asset += fills ? "-edge" : "-inset";
    if (threeCues) asset += "-d" + drops + "-t" + lastDrop + "-f" + lastFull;
    if (video.currentSrc === MEDIA) asset += "-opt";
    pending = true;
    try {
      await fetch("/api/preview", { method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"frame",screen:key,source:key,asset,device,state:playing?"playing":"slide",
        position:video.currentTime || 0,jpeg:""}),keepalive:true });
    } catch {} finally { pending = false; }
  }
  const reporter = setInterval(report, 1750);
  window.addEventListener("pageshow", tick);
  document.addEventListener("visibilitychange", tick);
  tick();
}
if (!valid) location.replace(restore); else start();
