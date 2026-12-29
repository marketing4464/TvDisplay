// Capture only the media element currently mounted on a signage output.
// Never request screen, camera, microphone or desktop access.
function sample(stage, previous) {
  const media = stage.firstElementChild;
  const asset = media?.dataset.asset || "";
  const video = media?.tagName === "VIDEO";
  const position = video && Number.isFinite(media.currentTime) ? media.currentTime : 0;
  let state = media?.tagName === "IMG" ? "image" : asset ? "slide" :
    stage.dataset.loading === "true" ? "loading" : "empty";
  if (video) {
    const stalled = previous?.media === media && previous.position === position;
    state = media.error ? "error" : media.ended ? "ended" : media.paused ? "paused" :
      media.readyState < 3 || stalled ? "buffering" : "playing";
  }

  let jpeg = "";
  const w = video ? media.videoWidth : media?.naturalWidth;
  const h = video ? media.videoHeight : media?.naturalHeight;
  if (asset && w && h && (!video || media.readyState >= 2)) {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 400;
      canvas.height = Math.min(360, Math.round(400 * stage.clientHeight / stage.clientWidth)) || 225;
      const fit = getComputedStyle(media).objectFit === "contain" ? Math.min : Math.max;
      const scale = fit(canvas.width / w, canvas.height / h);
      const ctx = canvas.getContext("2d", { alpha: false });
      ctx.drawImage(media, (canvas.width - w * scale) / 2, (canvas.height - h * scale) / 2,
        w * scale, h * scale);
      for (const quality of [0.64, 0.38, 0.2]) {
        const data = canvas.toDataURL("image/jpeg", quality).split(",")[1];
        if (data?.length <= 34000) {
          jpeg = data;
          break;
        }
      }
    } catch {
      // A cross-origin fallback may be playable but can't be drawn to a canvas.
    }
  }
  return { payload: { asset, position, state, jpeg }, media, position };
}

export function reportPreviews(outputs, isShared) {
  const device = Array.from(crypto.getRandomValues(new Uint32Array(3)), n => n.toString(36)).join("-");
  const tv = outputs.length === 1 && new URLSearchParams(location.search).get("tv");
  const tvKey = /^(?:[1-9]|1\d|2[0-5])$/.test(tv) ? "tv-" + tv : "";
  const controller = new AbortController();
  const { signal } = controller;
  let timer;
  let active = [];
  let nextCheck = 0;
  const last = new Map();

  async function tick() {
    let delay = 8000;
    try {
      if (Date.now() >= nextCheck) {
        const response = await fetch("/api/preview", { signal, cache: "default" });
        if (!response.ok) throw new Error("Preview check unavailable");
        const { screens } = await response.json();
        const wanted = (id) => screens.some((s) => s.screen === id && (!s.device || s.device === device));
        active = outputs.map(({ screenId, stage }) => ({
          screenId, stage, key: tvKey && wanted(tvKey) ? tvKey : screenId,
        })).filter(({ key }) => wanted(key));
        nextCheck = Date.now() + 7500;
        for (const id of last.keys()) {
          if (!active.some(({ screenId }) => screenId === id)) last.delete(id);
        }
      }
      if (signal.aborted) return;
      if (active.length) {
        delay = 1600;
        await Promise.all(active.map(async ({ screenId, stage, key }) => {
          if (!stage?.isConnected) return;
          const id = stage.firstElementChild?.dataset.asset;
          if (id && !isShared(id)) return;
          const previous = last.get(screenId);
          if (previous?.media === stage.firstElementChild && previous?.payload.state === "image"
            && Date.now() - previous.time < 3000) return;
          const frame = sample(stage, previous);
          last.set(screenId, { ...frame, time: Date.now() });
          const response = await fetch("/api/preview", {
            method: "POST", signal, headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "frame", screen: key, source: screenId, device, ...frame.payload }),
          });
          if (response.ok && !(await response.json()).watching) {
            active = active.filter((item) => item.screenId !== screenId);
          }
        }));
      }
    } catch {
      // An unavailable monitor must never interrupt playback.
      active = [];
      nextCheck = 0;
      delay = 15000;
    }
    if (!signal.aborted) timer = setTimeout(tick, delay);
  }
  tick();
  return () => {
    controller.abort();
    clearTimeout(timer);
  };
}
