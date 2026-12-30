// The TV Hub links opt in per receiver. Keep the event clock and media logic
// independent of browser-specific display controls and any status requests.
const tv = new URLSearchParams(location.search).get("tv");
const selected = ["4","5","6","7","9","12","13","15","16","18"].includes(tv);
const root = document.documentElement;
const full = () => Boolean(document.fullscreenElement || document.webkitFullscreenElement ||
  matchMedia("(display-mode: fullscreen)").matches);
const fits = () => Math.abs(innerWidth - screen.width) <= 1 && Math.abs(innerHeight - screen.height) <= 1;

function hideToolbar() {
  if (!fits() && !full()) window.scrollBy(0, Math.ceil(innerHeight / 2));
}

async function expand() {
  if (full() || fits()) return;
  try {
    if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: "hide" });
    else if (root.webkitRequestFullscreen) await root.webkitRequestFullscreen();
  } catch { hideToolbar(); }
}

function setup() {
  root.classList.add("tv");
  // Use a real remote input when Silk offers the Fullscreen API.
  window.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === "ArrowDown") expand();
  });
  window.addEventListener("click", expand);
  window.addEventListener("pageshow", hideToolbar);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) hideToolbar();
  });
  for (const delay of [800, 4500, 10000]) setTimeout(hideToolbar, delay);
  const observer = new MutationObserver(() => {
    if (document.body.dataset.phase === "countdown" || document.body.dataset.phase === "celebration") hideToolbar();
    if (document.body.dataset.phase !== "standby") observer.disconnect();
  });
  observer.observe(document.body, { attributes: true, attributeFilter: ["data-phase"] });
}

// Short, on-demand commissioning check for Dec 30 only. The existing preview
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
      "screen", size(screen.width, screen.height), "view", size(innerWidth, innerHeight),
      "frame", size(box.width, box.height), full() ? "native" : "window",
      fits() ? "fit" : "inset", document.hidden ? "hidden" : "visible",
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

if (selected) {
  setup();
  if (Date.now() < Date.parse("2026-12-31T00:00:00-05:00")) checkLayout();
}
