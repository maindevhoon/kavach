const assetPath = "/kavach/film/";
export const ridePoster = assetPath + "poster.webp";
export const lastRideFrame = 169;

const framesPerSheet = 12;
const detailColumns = 4;
const previewStep = 2;
const previewsPerSheet = 44;
const previewColumns = 8;
const previewWidth = 384;
const previewHeight = 216;

export function createRideFrames(
  canvas: HTMLCanvasElement,
  onReady: () => void,
  compact: boolean,
) {
  const width = compact ? 640 : 960;
  const height = compact ? 360 : 540;
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) return;

  const variant = compact ? "compact" : "wide";
  const sheets = new Map<number, HTMLImageElement>();
  const pending = new Set<number>();
  const failed = new Set<number>();
  const previews: HTMLImageElement[] = [];
  let fastPreview: HTMLImageElement | undefined;
  let end: HTMLImageElement | undefined;
  let started = false;
  let active = true;
  let drawnImage: HTMLImageElement | undefined;
  let drawnCell = -1;

  function load(
    name: string,
    priority: HTMLImageElement["fetchPriority"] = "low",
  ) {
    const image = new Image();
    image.fetchPriority = priority;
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
    paint(index: number, direction: number) {
      if (!started) {
        started = true;
        // A small strip covers the ride while the denser frames transfer.
        void load("preview-fast", "high")
          .then((image) => {
            if (active) {
              fastPreview = image;
              onReady();
            }
          })
          .catch(() => {});
        for (const part of [0, 1]) {
          void load(`preview-dense-${part}`, part === 0 ? "auto" : "low")
            .then((image) => {
              if (active) {
                previews[part] = image;
                onReady();
              }
            })
            .catch(() => {});
        }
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
      if (index > 0 && index < lastRideFrame) {
        prepare(sheet);
        prepare(sheet + direction);
      }
      for (const key of sheets.keys()) {
        if (Math.abs(key - sheet) > 1) sheets.delete(key);
      }

      const detail = sheets.get(sheet);
      if (index === 0) {
        if (canvas.style.visibility === "visible")
          canvas.style.visibility = "hidden";
      } else if (index === lastRideFrame && end) {
        draw(end, 0, 1, end.width, end.height);
      } else if (detail && index < lastRideFrame) {
        draw(detail, index % framesPerSheet, detailColumns, width, height);
      } else {
        const previewFrame = Math.round(index / previewStep);
        const part = Math.floor(previewFrame / previewsPerSheet);
        const preview = previews[part];
        if (preview) {
          draw(
            preview,
            previewFrame % previewsPerSheet,
            previewColumns,
            previewWidth,
            previewHeight,
          );
        } else if (fastPreview) {
          draw(fastPreview, Math.round(index / 8), 6, 192, 108);
        }
      }
    },
    dispose() {
      active = false;
      sheets.clear();
      previews.length = 0;
      fastPreview = undefined;
    },
  };
}
