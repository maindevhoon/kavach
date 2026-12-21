const assetPath = "/kavach/film/";
export const ridePoster = assetPath + "poster.webp";
export const lastRideFrame = 169;

const framesPerSheet = 12;
const columns = 4;
const width = 960;
const height = 540;

export function createRideFrames(
  canvas: HTMLCanvasElement,
  onReady: () => void,
) {
  // The film fills the viewport height on portrait screens too. A narrow
  // viewport crops the edges, it doesn't reduce the required resolution.
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) return;

  const sheets = new Map<number, HTMLImageElement>();
  const pending = new Set<number>();
  const failed = new Set<number>();
  let active = true;
  let current = 0;
  let direction = 1;
  let keyframes: HTMLImageElement | undefined;
  function nearby(sheet: number) {
    const ahead = (sheet - current) * direction;
    return ahead >= -1 && ahead <= 2;
  }
  let drawnImage: HTMLImageElement | undefined;
  let drawnCell = -1;
  let end: HTMLImageElement | undefined;

  function load(name: string, priority: HTMLImageElement["fetchPriority"]) {
    const image = new Image();
    image.fetchPriority = priority;
    image.src = assetPath + name;
    return image.decode().then(() => image);
  }

  function prepare(sheet: number) {
    if (
      sheet < 0 ||
      sheet * framesPerSheet >= lastRideFrame ||
      sheets.has(sheet) ||
      pending.has(sheet) ||
      failed.has(sheet) ||
      (sheet !== current && pending.size >= 2) ||
      pending.size >= 3
    )
      return;

    pending.add(sheet);
    const priority = sheet === current ? "high" : "auto";
    void load("wide-" + sheet + ".webp", priority)
      .catch(() => {
        // Only downgrade after a real failure, never while waiting for data.
        if (active && nearby(sheet))
          return load("compact-" + sheet + ".webp", priority);
      })
      .then((image) => {
        if (active && image && nearby(sheet)) sheets.set(sheet, image);
      })
      .catch(() => failed.add(sheet))
      .finally(() => {
        pending.delete(sheet);
        if (active) onReady();
      });
  }

  function draw(image: HTMLImageElement, cell: number, frameWidth: number) {
    if (!context) return;
    if (drawnImage !== image || drawnCell !== cell) {
      const frameHeight = (frameWidth * height) / width;
      context.drawImage(
        image,
        (cell % columns) * frameWidth,
        Math.floor(cell / columns) * frameHeight,
        frameWidth,
        frameHeight,
        0,
        0,
        width,
        height,
      );
      drawnImage = image;
      drawnCell = cell;
    }
    if (canvas.style.visibility !== "visible")
      canvas.style.visibility = "visible";
  }

  // The first frame of every sheet fits in a single small transfer.
  // This keeps distant scroll targets available even on high-latency links.
  void load("keyframes.avif", "high")
    .then((image) => {
      if (active) {
        keyframes = image;
        onReady();
      }
    })
    .catch(() => {});
  void load("phone.webp", "low")
    .then((image) => {
      if (active) {
        end = image;
        onReady();
      }
    })
    .catch(() => {});

  return {
    paint(index: number, scrollDirection: number) {
      direction = scrollDirection;
      current = Math.floor(index / framesPerSheet);
      for (const key of sheets.keys()) {
        if (!nearby(key)) sheets.delete(key);
      }

      prepare(current);
      prepare(current + direction);
      // Keep a short lead in travel order. Requesting the whole film at
      // once competes with the frames the viewer needs immediately.
      if (index > 0) prepare(current + 2 * direction);
      if (index === 0) {
        canvas.style.visibility = "hidden";
        return;
      }
      if (index === lastRideFrame && end) {
        draw(end, 0, width);
        return;
      }

      // Never stretch a thumbnail. Use a source-size keyframe until the
      // exact frame arrives, then repaint even if scrolling has stopped.
      if (!sheets.has(current) && keyframes) {
        const cell =
          direction > 0
            ? current
            : Math.min(current + 1, Math.floor(lastRideFrame / framesPerSheet));
        draw(keyframes, cell, width);
        return;
      }
      const sheet = sheets.has(current) ? current : current - direction;
      const image = sheets.get(sheet);
      if (!image) return;
      const frame = Math.min(index, lastRideFrame - 1);
      const cell = Math.max(
        0,
        Math.min(framesPerSheet - 1, frame - sheet * framesPerSheet),
      );
      draw(image, cell, image.naturalWidth / columns);
    },
    dispose() {
      active = false;
      sheets.clear();
      drawnImage = undefined;
      keyframes = undefined;
      end = undefined;
    },
  };
}
