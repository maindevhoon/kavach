const assetPath = "/kavach/film/";
export const ridePoster = assetPath + "poster.webp";
export const lastRideFrame = 169;

const framesPerSheet = 12;
const detailColumns = 4;
const previewStep = 4;
const previewColumns = 8;
const previewWidth = 432;
const previewHeight = 243;

export function createRideFrames(
  canvas: HTMLCanvasElement,
  onReady: () => void,
  compact: boolean,
) {
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) return;

  const width = compact ? 640 : 960;
  const height = compact ? 360 : 540;
  const variant = compact ? "compact" : "wide";
  const sheets = new Map<number, HTMLImageElement>();
  const pending = new Set<number>();
  const failed = new Set<number>();
  let preview: HTMLImageElement | undefined;
  let end: HTMLImageElement | undefined;
  let started = false;
  let active = true;
  let drawnImage: HTMLImageElement | undefined;
  let drawnCell = -1;

  function load(name: string) {
    const image = new Image();
    image.fetchPriority = name === "preview" ? "high" : "low";
    image.src = `${assetPath}${name}.webp`;
    return image.decode().then(() => image);
  }

  function prepare(sheet: number) {
    if (
      sheet < 0 ||
      sheet * framesPerSheet >= lastRideFrame ||
      sheets.has(sheet) ||
      pending.has(sheet) ||
      failed.has(sheet) ||
      pending.size >= 2
    )
      return;

    pending.add(sheet);
    void load(`${variant}-${sheet}`)
      .then((image) => {
        if (active) sheets.set(sheet, image);
      })
      .catch(() => failed.add(sheet))
      .finally(() => {
        pending.delete(sheet);
        if (active) onReady();
      });
  }

  function draw(
    image: HTMLImageElement,
    cell: number,
    columns: number,
    w: number,
    h: number,
  ) {
    if (!context) return;
    if (drawnImage !== image || drawnCell !== cell) {
      context.drawImage(
        image,
        (cell % columns) * w,
        Math.floor(cell / columns) * h,
        w,
        h,
        0,
        0,
        canvas.width,
        canvas.height,
      );
      drawnImage = image;
      drawnCell = cell;
    }
    if (canvas.style.visibility !== "visible")
      canvas.style.visibility = "visible";
  }

  return {
    paint(index: number, direction: number, targetIndex: number) {
      if (!started) {
        started = true;
        // Keep a lightweight timeline ready for fast scrolling and cold loads.
        void load("preview")
          .then((image) => {
            if (active) preview = image;
          })
          .catch(() => {})
          .finally(() => {
            if (active) onReady();
          });
        void load("phone")
          .then((image) => {
            if (active) {
              end = image;
              onReady();
            }
          })
          .catch(() => {});
      }

      const sheet = Math.floor(index / framesPerSheet);
      const targetSheet = Math.floor(targetIndex / framesPerSheet);
      if (index < lastRideFrame) {
        prepare(sheet);
        prepare(targetSheet === sheet ? sheet + direction : targetSheet);
      }
      for (const key of sheets.keys()) {
        if (Math.abs(key - sheet) > 1 && key !== targetSheet)
          sheets.delete(key);
      }

      const detail = sheets.get(sheet);
      if (index === 0) {
        if (canvas.style.visibility === "visible")
          canvas.style.visibility = "hidden";
      } else if (index === lastRideFrame && end) {
        draw(end, 0, 1, end.width, end.height);
      } else if (detail && index < lastRideFrame) {
        draw(detail, index % framesPerSheet, detailColumns, width, height);
      } else if (preview) {
        draw(
          preview,
          Math.round(index / previewStep),
          previewColumns,
          previewWidth,
          previewHeight,
        );
      }
    },
    dispose() {
      active = false;
      sheets.clear();
    },
  };
}
