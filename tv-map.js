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

export function renderTvMap(shell) {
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
    </div>`,
    `<a class="btn ghost small" href="${mapImage}" target="_blank" rel="noopener">
      Original map <img src="./assets/lucide/external-link.svg" width="14" height="14" alt="">
    </a>`,
  );

  const layout = document.querySelector(".tv-layout");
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
      selectTv(Number(button.dataset.tv));
      if (!drawing.contains(button)) {
        centerSelected();
        layout.querySelector(".tv-plan").scrollIntoView({ block: "nearest" });
      }
    } else if (button.dataset.zoom) {
      const action = button.dataset.zoom;
      setZoom(action === "fit" ? 0 : zoom + (action === "in" ? 1 : -1));
    }
  });
  selectTv(1);
  setZoom(0);
}
