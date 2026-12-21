const assetPath = "/kavach/film/";
export const ridePoster = assetPath + "poster.webp";
export const lastRideFrame = 169;

// ride-v1.mp4 contains frames 000..169 at 30 fps, with a keyframe at least
// every 12 frames. Seek to the middle of a frame to avoid rounding down.
const fps = 30;
const width = 960;
const height = 540;

export function createRideFrames(
  canvas: HTMLCanvasElement,
  onReady: () => void,
) {
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) return;

  // Some static hosts ignore byte ranges. A local Blob keeps random
  // access reliable in either direction and avoids repeated downloads.
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  const controller = new AbortController();
  let objectUrl: string | undefined;
  let failed = false;
  void fetch(assetPath + "ride-v1.mp4", { signal: controller.signal })
    .then((response) => {
      if (!response.ok) throw Error("Film unavailable");
      return response.blob();
    })
    .then((blob) => {
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      video.src = objectUrl;
      video.load();
    })
    .catch(() => {
      if (!controller.signal.aborted) {
        failed = true;
        onReady();
      }
    });

  const strip = new Image();
  strip.src = assetPath + "keyframes.avif";
  const end = new Image();
  end.src = assetPath + "phone.webp";
  let requested = 0;
  let seeking = -1;
  let painted = -1;
  let preview = -1;
  let fallback: HTMLImageElement | undefined;
  let fallbackSheet = -1;

  function show() {
    canvas.style.visibility = "visible";
  }

  // Keep at most one seek in flight. Repeatedly changing currentTime before
  // the decoder finishes can prevent a single frame from being displayed.
  function present() {
    const decoded = seeking;
    seeking = -1;
    if (decoded < 0 || !requested || painted === requested || !context) return;
    // Some media engines report seek completion without changing frames.
    if (Math.abs(video.currentTime * fps - (decoded + 0.5)) > 1) {
      failed = true;
      onReady();
      return;
    }
    if (Math.abs(decoded - requested) <= 8 && video.readyState >= 2) {
      context.drawImage(video, 0, 0, width, height, 0, 0, width, height);
      painted = decoded;
      preview = -1;
      show();
    }
    if (requested !== decoded) onReady();
  }

  function drawCell(image: HTMLImageElement, cell: number) {
    context?.drawImage(
      image,
      (cell % 4) * width,
      Math.floor(cell / 4) * height,
      width,
      height,
      0,
      0,
      width,
      height,
    );
    painted = -1;
    show();
  }

  function paint(index: number) {
    requested = index;
    if (index === 0) {
      canvas.style.visibility = "hidden";
      painted = preview = -1;
      return;
    }
    if (painted === index) return;
    if (index === lastRideFrame && end.complete && end.naturalWidth) {
      drawCell(end, 0);
      painted = index;
      preview = -1;
      return;
    }
    const time = (index + 0.5) / fps;
    if (!failed && !video.error && video.readyState >= 1) {
      if (seeking < 0) {
        seeking = index;
        video.currentTime = time;
      }
      return;
    }

    // The full-size strip covers the initial download. Only request individual
    // sheets when the browser cannot play H.264 or the video request failed.
    const sheet = Math.floor(index / 12);
    if ((failed || video.error) && sheet !== fallbackSheet) {
      fallbackSheet = sheet;
      if (fallback) fallback.onload = null;
      fallback = new Image();
      fallback.onload = onReady;
      fallback.src = assetPath + "wide-" + sheet + ".webp";
    }
    if (fallback?.complete && fallback.naturalWidth && index < lastRideFrame) {
      drawCell(fallback, index % 12);
      painted = index;
      preview = -1;
    } else if (strip.complete && strip.naturalWidth) {
      const cell = Math.round(index / 12);
      if (cell !== preview) drawCell(strip, cell);
      preview = cell;
    }
  }

  video.onseeked = present;
  video.onloadedmetadata = video.onloadeddata = video.onerror = onReady;
  strip.onload = end.onload = onReady;
  return {
    paint,
    dispose() {
      strip.onload = end.onload = null;
      if (fallback) fallback.onload = null;
      video.onseeked =
        video.onloadedmetadata =
        video.onloadeddata =
        video.onerror =
          null;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      video.removeAttribute("src");
      video.load();
    },
  };
}
