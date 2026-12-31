// The unnumbered link is for the promo group. Only the individually
// assigned links can take part in the temporary per-TV layout check.
const tv = new URLSearchParams(location.search).get("tv");
const selected = ["4","5","6","7","9","12","13","15","16","18"].includes(tv);
const root = document.documentElement;
const full = () => Boolean(document.fullscreenElement || document.webkitFullscreenElement ||
  matchMedia("(display-mode: fullscreen)").matches);
const fits = () => Math.abs(innerWidth - screen.width) <= 1 && Math.abs(innerHeight - screen.height) <= 1;
let outcome = "initial";
let input = false;
let requesting = false;

function hideToolbar() {
  if (!fits() && !full()) window.scrollBy({ top: Math.ceil(innerHeight / 2), behavior: "smooth" });
}

// One-time comparison on the promo test receiver. Only move the blank
// background, never synthesize remote input or move the visible board.
function checkSteppedScroll() {
  if (tv !== "4" || !new URLSearchParams(location.search).has("steps") ||
      Date.now() >= Date.parse("2026-12-31T00:00:00-05:00")) return;
  setTimeout(() => {
    let steps = 0;
    const timer = setInterval(() => {
      if (full() || fits() || document.hidden || steps >= 12) return clearInterval(timer);
      window.scrollBy(0, 48);
      steps++;
    }, 120);
  }, 2000);
}

async function expand() {
  if (requesting || full() || fits()) return;
  requesting = true;
  try {
    if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: "hide" });
    else if (root.webkitRequestFullscreen) await root.webkitRequestFullscreen();
    else { outcome = "unavailable"; return; }
    outcome = "granted";
  } catch {
    outcome = "denied";
  } finally {
    requesting = false;
  }
}

function setup() {
  // Use a real remote input when Silk offers the Fullscreen API.
  function remote(event) {
    if (!event.isTrusted || ["Escape", "Backspace", "BrowserBack"].includes(event.key)) return;
    input = true;
    expand();
  }
  window.addEventListener("keydown", remote, true);
  window.addEventListener("pointerdown", remote, true);
  window.addEventListener("click", remote, true);
  // Ask once on launch and once when the timed show takes over. A
  // receiver joining mid-show only needs the launch request. Never
  // interrupt playback or re-prompt on each clock update or at midnight.
  let sawStandby = false;
  const observer = new MutationObserver(checkPhase);
  function checkPhase() {
    const phase = document.body.dataset.phase;
    if (!phase) return;
    if (phase === "standby") {
      sawStandby = true;
      return;
    }
    observer.disconnect();
    if (phase === "countdown" || phase === "celebration") {
      if (sawStandby) expand();
      hideToolbar();
    }
  }
  observer.observe(document.body, { attributes: true, attributeFilter: ["data-phase"] });
  if (document.body.dataset.phase !== "finished") expand();
  checkPhase();
  checkSteppedScroll();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) hideToolbar();
  });
  // Leave room for the Fire TV controller's initial Down commands. Only
  // try scrolling the background afterward if the browser still has a bar.
  setTimeout(hideToolbar, 18000);
}

// Short, on-demand commissioning check. The existing preview
// service discards unwatched reports. Never send photos or board text.
function checkLayout() {
  const key = "screen-nyefit-" + tv;
  const device = "fit-" + Math.random().toString(36).slice(2);
  const started = Date.now();
  let pending = false;
  const timer = setInterval(async () => {
    if (Date.now() - started > 90000) {
      clearInterval(timer);
      return;
    }
    if (pending) return;
    const box = document.querySelector("iframe").getBoundingClientRect();
    const size = (w, h) => Math.round(w) + "x" + Math.round(h);
    const asset = [
      "s" + size(screen.width, screen.height), "v" + size(innerWidth, innerHeight),
      "f" + size(box.width, box.height), full() ? "full" : outcome,
      fits() ? "fit" : "inset", document.hidden ? "hidden" : "visible",
      input ? "input" : "idle", "y" + Math.round(scrollY),
      /Silk/i.test(navigator.userAgent) ? "silk" : "web",
      document.body.dataset.eventStart === String(Date.parse("2026-12-31T23:50:00-05:00")) ? (document.body.dataset.eventBytes === "214642996" ? "2350opt" : "2350") : "pending",
    ].join("-");
    pending = true;
    try {
      const response = await fetch("/api/preview", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"frame",screen:key,source:key,asset,device,state:"slide",position:0,jpeg:""}),
      });
      if ((await response.json()).watching && fits() && !document.hidden && Date.now() - started > 16500) {
        clearInterval(timer);
      }
    } catch { /* No preview service is required for playback. */ }
    finally { pending = false; }
  }, 3200);
}

if (!tv || selected) setup();
// Recheck only the ten numbered, optimized players during outage recovery.
// The short-lived reports contain display measurements, never page content.
if (selected && location.pathname === "/nye-2027" &&
    new URLSearchParams(location.search).get("v") === "opt" &&
    Date.now() < Date.parse("2026-12-31T14:15:00-05:00")) checkLayout();
