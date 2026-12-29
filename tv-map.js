const mapImage = "./assets/tv-map.png";
const width = 1545;
const height = 1999;
// Exclude the printed heading from the interactive viewport, keeping the original intact.
const planTop = 280;
const channels = {
  Waitlist: "#087969",
  Pricing: "#6442b0",
  "Shot Wall": "#ab4708",
  Promo: "#1264b7",
  Kitchen: "#ac3054",
  "Mini Golf": "#417425",
};

// TV number, expected content, and the printed box in original image pixels.
const televisions = [
  [1, "Waitlist", 1096, 1909, 55, 90],
  [2, "Pricing", 1096, 1814, 55, 91],
  [3, "Shot Wall", 1002, 1871, 55, 91],
  [4, "Promo", 940, 1663, 90, 56],
  [5, "Promo", 940, 1597, 90, 55],
  [6, "Kitchen", 1051, 1344, 90, 72],
  [7, "Waitlist", 910, 1344, 90, 72],
  [8, "Kitchen", 772, 1344, 90, 72],
  [9, "Promo", 707, 873, 90, 81],
  [10, "Promo", 34, 800, 80, 90],
  [11, "Kitchen", 540, 637, 91, 80],
  [12, "Promo", 910, 1016, 90, 81],
  [13, "Promo", 910, 890, 90, 91],
  [14, "Shot Wall", 540, 491, 72, 91],
  [15, "Promo", 1110, 873, 91, 81],
  [16, "Promo", 1390, 1024, 89, 90],
  [17, "Kitchen", 1156, 1254, 70, 91],
  [18, "Promo", 1396, 1371, 83, 90],
  [19, "Promo", 1225, 1692, 90, 70],
  [20, "Promo", 1110, 800, 91, 73],
  [21, "Promo", 707, 800, 90, 73],
  [22, "Waitlist", 540, 1237, 91, 90],
  [23, "Waitlist", 427, 1237, 101, 90],
  [24, "Waitlist", 427, 1507, 101, 91],
  [25, "Mini Golf", 540, 1507, 91, 91],
];

function marker([number, channel, x, y, w, h]) {
  const position = [
    `left:${(x + w / 2) / width * 100}%`,
    `top:${(y + h / 2 - planTop) / (height - planTop) * 100}%`,
    `width:${w / width * 100}%`,
    `height:${h / (height - planTop) * 100}%`,
    `--channel:${channels[channel]}`,
  ].join(";");
  return `<button class="tv-pin" data-tv="${number}" style="${position}"
    aria-label="TV ${number}, ${channel}" aria-pressed="false" title="TV ${number} · ${channel}">${number}</button>`;
}

function channelRow([channel, color]) {
  const group = televisions.filter(([, label]) => label === channel);
  return `<section class="tv-group" style="--channel:${color}">
    <h4>${channel}<span>${group.length} ${group.length === 1 ? "TV" : "TVs"}</span></h4>
    <div class="tv-numbers">${group.map(([number]) => `
      <button data-tv="${number}" aria-pressed="false" aria-label="Find TV ${number}, ${channel}">${number}</button>
    `).join("")}</div>
  </section>`;
}

function zoomButton(action, name, icon) {
  return `<button data-zoom="${action}" title="${name}" aria-label="${name}">
    <img src="./assets/lucide/${icon}.svg" alt="" width="18" height="18">
  </button>`;
}

const boards = {
  Waitlist: { name: "OnPar Waitlist", url: "https://onparwaitlist.com/view" },
  Kitchen: { name: "OnPar Kitchen Board", url: "https://onpar-kitchen-board.vercel.app/board" },
};
const defaultSources = {
  Waitlist: "Waitlist",
  Kitchen: "Kitchen",
  Pricing: "screen-oqu47hi2",
  Promo: "screen-dz8x0ld1",
  "Shot Wall": "screen-k2guw3l5",
  "Mini Golf": "screen-iew7gvo0",
};

function previewDialog() {
  return `
    <dialog class="tv-preview" aria-labelledby="preview-title">
      <header>
        <div>
          <h3 id="preview-title"></h3>
          <p class="preview-expected"></p>
        </div>
        <button class="preview-close" title="Close preview" aria-label="Close preview">
          <img src="./assets/lucide/x.svg" width="22" height="22" alt="">
        </button>
      </header>
      <div class="preview-stage"></div>
      <div class="preview-status">
        <strong role="status"></strong>
        <span></span>
      </div>
      <p class="preview-detail"></p>
      <footer>
        <label>Preview source<select aria-label="Preview source"></select></label>
        <div class="preview-actions">
          <a class="btn small ghost" href="https://onparwaitlist.com/tvhub" target="_blank" rel="noopener">TV Hub
            <img src="./assets/lucide/external-link.svg" width="14" height="14" alt="">
          </a>
          <a class="btn small ghost" data-open-board target="_blank" rel="noopener">Open board</a>
          <button class="btn small primary" data-tv-copy>Copy TV player link</button>
        </div>
      </footer>
    </dialog>`;
}

function setupPreview(dialog, state) {
  const stage = dialog.querySelector(".preview-stage");
  const status = dialog.querySelector(".preview-status strong");
  const stamp = dialog.querySelector(".preview-status span");
  const detail = dialog.querySelector(".preview-detail");
  const source = dialog.querySelector("select");
  const openBoard = dialog.querySelector("[data-open-board]");
  const copy = dialog.querySelector("[data-tv-copy]");
  const sources = new Map(state.screens.map((screen) => [screen.id, screen.name]));
  const overrides = new Map();
  let tv;
  let stop;
  let idleTimer;
  let copyTimer;

  for (const [id, board] of Object.entries(boards)) source.add(new Option(board.name, id));
  for (const [id, name] of sources) source.add(new Option(name, id));

  function reset() {
    stop?.();
    stop = null;
    clearTimeout(idleTimer);
    clearTimeout(copyTimer);
    copy.textContent = "Copy TV player link";
    stage.replaceChildren();
    status.textContent = "";
    stamp.textContent = "";
    detail.textContent = "";
  }

  function watchScreen(screen) {
    const controller = new AbortController();
    const { signal } = controller;
    let pollTimer;
    let staleTimer;
    let previous;
    const started = Date.now();
    const image = new Image();
    image.alt = "Current SignalDeck player frame";
    const states = {
      image: "Image", playing: "Playing", paused: "Paused", buffering: "Buffering",
      ended: "Video ended", error: "Playback error", slide: "Slide", loading: "Loading", empty: "No playlist",
    };
    function waiting(message) {
      previous = null;
      stage.textContent = message;
      status.textContent = "No current frame";
      stamp.textContent = "";
      detail.textContent = sources.get(screen);
    }

    function display(frame, latency) {
      if (!frame || frame.age + latency >= 8000 || (frame.jpeg === null && !previous)) {
        waiting(Date.now() - started < 17000 ? "Connecting to player…" : "No player reporting");
        return;
      }
      const asset = state.assets.find((item) => item.id === frame.asset);
      if (frame.jpeg) {
        image.src = "data:image/jpeg;base64," + frame.jpeg;
        if (!stage.contains(image)) stage.replaceChildren(image);
      } else if (frame.jpeg !== null) {
        stage.textContent = frame.state === "slide" ? asset?.headline || asset?.name || "Slide" :
          ["empty", "error", "loading"].includes(frame.state) ? states[frame.state] : "Frame unavailable";
      }
      status.textContent = frame.exact ? `TV ${tv} player` : "Shared feed · TV unverified";
      const progress = frame.position > 0 ? ` · ${Math.floor(frame.position / 60)}:${String(Math.floor(frame.position % 60)).padStart(2, "0")}` : "";
      stamp.textContent = `${states[frame.state]}${progress} · ${new Date(frame.at).toLocaleTimeString()}`;
      detail.textContent = [sources.get(frame.source), asset?.name].filter(Boolean).join(" · ");
      previous = frame;
      clearTimeout(staleTimer);
      staleTimer = setTimeout(() => waiting("Player signal lost"), 8000 - frame.age - latency);
    }
    async function poll() {
      const sent = Date.now();
      try {
        const response = await fetch("/api/preview", {
          method: "POST", signal, cache: "no-store", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "watch", screen, tv, since: previous?.at, device: previous?.device,
          }),
        });
        if (!response.ok) throw new Error("Preview unavailable");
        const { frame } = await response.json();
        if (!signal.aborted) display(frame, Date.now() - sent);
      } catch {
        if (!signal.aborted) waiting("Preview unavailable · Reconnecting…");
      }
      if (!signal.aborted) pollTimer = setTimeout(poll, previous ? 1450 : 2100);
    }
    waiting("Connecting to player…");
    poll();
    return () => {
      controller.abort();
      clearTimeout(staleTimer);
      clearTimeout(pollTimer);
    };
  }

  function refresh() {
    reset();
    if (!dialog.open || document.hidden) return;
    const board = boards[source.value];
    openBoard.hidden = !board;
    copy.hidden = Boolean(board) || !source.value;
    if (board) {
      openBoard.href = board.url;
      status.textContent = "Live board source";
      detail.textContent = `${board.name} · TV connection unverified`;
      const iframe = document.createElement("iframe");
      iframe.title = board.name;
      iframe.src = board.url;
      iframe.referrerPolicy = "no-referrer";
      iframe.tabIndex = -1;
      iframe.setAttribute("sandbox", "allow-scripts allow-same-origin");
      stage.append(iframe);
      const observer = new ResizeObserver(() => {
        iframe.style.transform = `scale(${stage.clientWidth / 1280})`;
      });
      observer.observe(stage);
      stop = () => observer.disconnect();
    } else if (source.value) {
      stop = watchScreen(source.value);
    } else {
      stage.textContent = "No matching player";
    }
    // Avoid an unattended dashboard pulling frames indefinitely.
    idleTimer = setTimeout(() => {
      reset();
      const resume = document.createElement("button");
      resume.className = "btn ghost";
      resume.textContent = "Resume preview";
      resume.onclick = refresh;
      stage.append(resume);
      status.textContent = "Preview paused";
    }, 5 * 60 * 1000);
  }

  copy.onclick = async () => {
    const url = new URL(location.pathname, location.origin);
    url.searchParams.set("tv", tv);
    url.hash = "#/player/" + source.value;
    try {
      await navigator.clipboard.writeText(url.href);
      copy.textContent = "Link copied";
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => { copy.textContent = "Copy TV player link"; }, 2000);
    } catch {
      window.prompt("TV player link", url.href);
    }
  };
  source.onchange = () => {
    overrides.set(tv, source.value);
    refresh();
  };
  dialog.querySelector(".preview-close").onclick = () => dialog.close();
  dialog.onclose = reset;
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  document.addEventListener("visibilitychange", refresh);
  return {
    show(number, channel) {
      tv = number;
      source.value = overrides.get(tv) || defaultSources[channel];
      dialog.querySelector("h3").textContent = `TV ${tv}`;
      dialog.querySelector(".preview-expected").textContent = `Expected · ${channel}`;
      dialog.showModal();
      refresh();
    },
    destroy() {
      reset();
      document.removeEventListener("visibilitychange", refresh);
    },
  };
}

export function renderTvMap(shell, state) {
  shell("TV Map", `On Par Entertainment · ${televisions.length} TVs`, `
    <div class="tv-layout">
      <section class="tv-plan" aria-label="Floor plan">
        <div class="tv-toolbar">
          <h3>Floor plan</h3>
          <div class="tv-zoom">
            ${zoomButton("out", "Zoom out", "zoom-out")}
            <output aria-label="Map zoom"></output>
            ${zoomButton("in", "Zoom in", "zoom-in")}
            ${zoomButton("fit", "Fit floor plan", "scan")}
          </div>
        </div>
        <div class="tv-viewport">
          <div class="tv-drawing" style="aspect-ratio:${width}/${height - planTop}">
            <img src="${mapImage}" width="${width}" height="${height}" draggable="false"
              alt="On Par Entertainment floor plan" style="top:-${planTop / (height - planTop) * 100}%">
            ${televisions.map(marker).join("")}
          </div>
        </div>
      </section>
      <div class="tv-selection" role="status" aria-atomic="true">
        <span class="tv-selected-number"></span>
        <div>Expected content<strong></strong></div>
      </div>
      <section class="tv-directory" aria-label="TV directory">
        <h3>TVs by content</h3>
        ${Object.entries(channels).map(channelRow).join("")}
      </section>
    </div>${previewDialog()}`,
    `<a class="btn ghost small" href="${mapImage}" target="_blank" rel="noopener">
      Original map <img src="./assets/lucide/external-link.svg" width="14" height="14" alt="">
    </a>`,
  );

  const layout = document.querySelector(".tv-layout");
  const preview = setupPreview(document.querySelector(".tv-preview"), state);
  const selection = layout.querySelector(".tv-selection");
  const viewport = layout.querySelector(".tv-viewport");
  const drawing = layout.querySelector(".tv-drawing");
  const zoomLevels = [100, 125, 150, 200, 250, 300];
  let zoom = 0;

  function centerSelected() {
    const pin = drawing.querySelector('[aria-pressed="true"]').getBoundingClientRect();
    const bounds = viewport.getBoundingClientRect();
    viewport.scrollBy(pin.x - bounds.x + (pin.width - bounds.width) / 2,
      pin.y - bounds.y + (pin.height - bounds.height) / 2);
  }

  function setZoom(level) {
    zoom = level;
    const percent = zoomLevels[zoom];
    drawing.style.setProperty("--zoom", percent / 100);
    layout.querySelector(".tv-zoom output").textContent = `${percent}%`;
    layout.querySelector('[data-zoom="out"]').disabled = zoom === 0;
    layout.querySelector('[data-zoom="in"]').disabled = zoom === zoomLevels.length - 1;
    if (zoom) centerSelected();
    else viewport.scrollTo(0, 0);
  }

  function selectTv(number) {
    const [, channel] = televisions.find(([id]) => id === number);
    for (const button of layout.querySelectorAll("[data-tv]")) {
      button.setAttribute("aria-pressed", String(Number(button.dataset.tv) === number));
    }
    selection.style.setProperty("--channel", channels[channel]);
    selection.querySelector(".tv-selected-number").textContent = `TV ${number}`;
    selection.querySelector("strong").textContent = channel;
  }

  layout.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.tv) {
      const number = Number(button.dataset.tv);
      selectTv(number);
      if (!drawing.contains(button)) {
        centerSelected();
        layout.querySelector(".tv-plan").scrollIntoView({ block: "nearest" });
      }
      preview.show(number, televisions.find(([id]) => id === number)[1]);
    } else if (button.dataset.zoom) {
      const action = button.dataset.zoom;
      setZoom(action === "fit" ? 0 : zoom + (action === "in" ? 1 : -1));
    }
  });
  selectTv(1);
  setZoom(0);
  return preview.destroy;
}
