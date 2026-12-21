import { useEffect, useRef, useState } from "react";
import { createRideFrames, lastRideFrame, ridePoster } from "./RideFrames";

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const easeInOut = (value: number) => value * value * (3 - 2 * value);
const phase = (progress: number, start: number, end: number) =>
  easeInOut(clamp((progress - start) / (end - start)));
const filmStart = 0.18;
// Give the cab footage more of the available scroll while retaining the phone cues.
const timelineAt = (scrollProgress: number) =>
  scrollProgress <= 0.7
    ? scrollProgress * (0.58 / 0.7)
    : 0.58 + (scrollProgress - 0.7) * (0.42 / 0.3);
const frameAt = (progress: number) =>
  Math.round(clamp(progress / 0.58) * lastRideFrame);

type Corner = [number, number];

// Project the flat device rectangle onto the four corners in the cab shot.
function projectPhone(corners: Corner[], width: number, height: number) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = corners;
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;
  const determinant = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(determinant) < 1) return "none";
  const g = (dx3 * dy2 - dx2 * dy3) / determinant;
  const h = (dx1 * dy3 - dx3 * dy1) / determinant;
  const matrix = [
    (x1 - x0 + g * x1) / width,
    (y1 - y0 + g * y1) / width,
    0,
    g / width,
    (x3 - x0 + h * x3) / height,
    (y3 - y0 + h * y3) / height,
    0,
    h / height,
    0,
    0,
    1,
    0,
    x0,
    y0,
    0,
    1,
  ];
  return "matrix3d(" + matrix.join(",") + ")";
}

export function Ride() {
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const film = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const phone = useRef<HTMLDivElement>(null);
  const [cueVisible, setCueVisible] = useState(true);
  const [phoneVisible, setPhoneVisible] = useState(false);
  const [gestureComplete, setGestureComplete] = useState(false);
  const [userResponded, setUserResponded] = useState(false);

  useEffect(() => {
    const root = section.current;
    const scene = stage.current;
    const container = film.current;
    const surface = canvas.current;
    const device = phone.current;
    if (!root || !scene || !container || !surface || !device) return;

    const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
    let frames: ReturnType<typeof createRideFrames>;
    let active = true;
    let raf = 0;
    let target = 0;
    let smoothed = 0;
    let lastTime: number | undefined;
    let lastScrollProgress = -1;
    let lastProgress = -1;
    let startPosition = 47;
    let endPosition = 47;
    let sectionTop = 0;
    let sectionEnd = 0;
    let phoneShown = false;
    let cueShown = true;
    let hasTapped = false;
    let from: Corner[] = [];
    let to: Corner[] = [];
    let deviceWidth = 1;
    let deviceHeight = 1;
    let visibleTravel = 1;

    function measureScene() {
      if (!scene || !root || !device || !container) return;
      if (motionPreference.matches) {
        device.style.removeProperty("transform");
        scene.style.removeProperty("--cue-opacity");
        scene.style.removeProperty("--title-zoom");
        scene.style.removeProperty("--title-ink");
        scene.style.removeProperty("--title-matte");
        phoneShown = true;
        cueShown = true;
        hasTapped = false;
        setPhoneVisible(true);
        setCueVisible(true);
        setGestureComplete(false);
        return;
      }
      const filmStyle = getComputedStyle(container);
      startPosition = parseFloat(filmStyle.getPropertyValue("--film-start"));
      endPosition = parseFloat(filmStyle.getPropertyValue("--film-end"));
      const width = scene.clientWidth;
      const height = container.clientHeight;
      const cover = Math.max(width / 960, height / 540);
      deviceWidth = Math.max(device.offsetWidth, 1);
      deviceHeight = Math.max(device.offsetHeight, 1);
      const originX =
        ((width - 960 * cover) * endPosition) / 100 - (width - deviceWidth) / 2;
      const originY = (height - 540 * cover) / 2 - (height - deviceHeight) / 2;
      const handsetInFilm: Corner[] = [
        [301, 142],
        [435, 126],
        [544, 409],
        [412, 439],
      ];
      from = handsetInFilm.map(([x, y]) => [
        x * cover + originX,
        y * cover + originY,
      ]);
      to = [
        [0, 0],
        [deviceWidth, 0],
        [deviceWidth, deviceHeight],
        [0, deviceHeight],
      ];
      visibleTravel = Math.max(1, root.offsetHeight - scene.offsetHeight);
      sectionTop = root.getBoundingClientRect().top + scrollY;
      sectionEnd = sectionTop + root.offsetHeight;
      lastScrollProgress = -1;
      lastProgress = -1;
      measure();
    }

    function schedule() {
      if (active && !raf) raf = requestAnimationFrame(render);
    }

    function render(time: number) {
      if (!scene || !surface) return;
      raf = 0;
      if (motionPreference.matches) return;
      const elapsed =
        lastTime === undefined ? 1000 / 60 : Math.min(32, time - lastTime);
      lastTime = time;
      const delta = target - smoothed;
      // Keep large wheel steps from jumping across the film in a single paint.
      const step = Math.min(
        Math.abs(delta) * -Math.expm1(-elapsed / 62),
        elapsed * 0.0026,
      );
      smoothed += Math.abs(delta) < 0.0008 ? delta : Math.sign(delta) * step;
      const progress = timelineAt(
        clamp((smoothed - filmStart) / (1 - filmStart)),
      );
      if (scrollY < sectionEnd && progress < 0.751) {
        frames ??= createRideFrames(surface, schedule);
        frames?.paint(frameAt(progress));
      }
      if (smoothed !== target) schedule();
      else lastTime = undefined;
      if (smoothed === lastScrollProgress) return;
      lastScrollProgress = smoothed;
      const previousProgress = lastProgress;
      lastProgress = progress;
      const titleZoom = 2 ** (phase(smoothed, 0.01, 0.23) * 6.3);
      scene.style.setProperty("--title-zoom", titleZoom.toFixed(3));
      scene.style.setProperty(
        "--title-ink",
        (1 - phase(smoothed, 0.025, 0.12)).toFixed(3),
      );
      scene.style.setProperty(
        "--title-matte",
        (1 - phase(smoothed, 0.178, 0.23)).toFixed(3),
      );
      const hintOpacity = 1 - phase(smoothed, 0.025, 0.105);
      scene.style.setProperty("--cue-opacity", hintOpacity.toFixed(3));
      if (hintOpacity > 0 !== cueShown) {
        cueShown = hintOpacity > 0;
        setCueVisible(cueShown);
      }
      if (startPosition !== endPosition) {
        const reframing = phase(progress, 0.19, 0.49);
        surface.style.objectPosition = `${startPosition + (endPosition - startPosition) * reframing}% 50%`;
      }

      const handoff = phase(progress, 0.649, 0.804);
      const black = phase(progress, 0.584, 0.751);
      const reveal = phase(progress, 0.603, 0.731);
      const screenReveal = phase(progress, 0.66, 0.79);
      const pressDepth =
        phase(progress, 0.87, 0.902) * (1 - phase(progress, 0.908, 0.932));
      scene.style.setProperty("--black", black.toFixed(3));
      scene.style.setProperty("--reveal", reveal.toFixed(3));
      scene.style.setProperty("--screen-reveal", screenReveal.toFixed(3));
      if (
        device &&
        (previousProgress < 0 ||
          handoff !== phase(previousProgress, 0.649, 0.804))
      ) {
        const corners = from.map<Corner>(([x, y], i) => [
          x + (to[i][0] - x) * handoff,
          y + (to[i][1] - y) * handoff,
        ]);
        device.style.transform =
          handoff === 1
            ? "none"
            : projectPhone(corners, deviceWidth, deviceHeight);
      }
      scene.style.setProperty("--tap-depth", pressDepth.toFixed(3));
      const shown = screenReveal >= 0.98;
      const tapped = progress >= 0.934;
      if (shown !== phoneShown) {
        phoneShown = shown;
        setPhoneVisible(shown);
      }
      if (tapped !== hasTapped) {
        hasTapped = tapped;
        setGestureComplete(tapped);
      }
    }

    function measure() {
      if (motionPreference.matches) return;
      const position = scrollY;
      const next = clamp((position - sectionTop) / visibleTravel);
      target = next;
      if (position >= sectionEnd) smoothed = next;
      schedule();
    }

    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measureScene);
    motionPreference.addEventListener("change", measureScene);
    measureScene();
    return () => {
      active = false;
      frames?.dispose();
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measureScene);
      motionPreference.removeEventListener("change", measureScene);
    };
  }, []);

  function startScrolling() {
    const root = section.current;
    const scene = stage.current;
    if (!root || !scene) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const step = reduced ? scene.clientHeight / 2 : scene.clientHeight * 0.96;
    film.current?.focus({ preventScroll: true });
    scrollTo({
      top: scrollY + root.getBoundingClientRect().top + step,
      behavior: reduced ? "instant" : "smooth",
    });
  }

  const safe = userResponded || gestureComplete;
  return (
    <section className="ride" ref={section} aria-label="Kavach check-in film">
      <div className="ride-stage" ref={stage}>
        <div
          className="ride-film"
          ref={film}
          role="img"
          tabIndex={-1}
          aria-label="A child looks out the window on a solo cab ride, then lifts their phone."
        >
          <img
            alt=""
            src={ridePoster}
            width="960"
            height="540"
            fetchPriority="high"
          />
          <canvas ref={canvas} width="960" height="540" aria-hidden="true" />
        </div>
        <div className="ride-black" aria-hidden="true" />
        <div className="ride-title-cutout" aria-hidden="true">
          <span className="ride-title-word">KAVACH</span>
        </div>
        <div className="ride-title-ink" aria-hidden="true">
          <span className="ride-title-word">KAVACH</span>
        </div>
        <button
          type="button"
          className="ride-cue"
          hidden={!cueVisible}
          onClick={startScrolling}
        >
          Scroll down{" "}
          <span className="site-icon icon-down" aria-hidden="true" />
        </button>
        <div
          className="ride-phone"
          ref={phone}
          inert={!phoneVisible}
          aria-hidden={!phoneVisible}
        >
          <div className="ride-screen">
            <span className="ride-camera" aria-hidden="true" />
            <div className="ride-system-bar" aria-hidden="true">
              <span>9:30</span>
              <span className="ride-system-icons">
                <i />
                <b />
              </span>
            </div>
            <strong className="ride-brand">KAVACH</strong>
            <div className="ride-warning">
              <span className="meta">SafeRoute check-in</span>
              <p role="status">
                {safe ? "You’re checked in." : "Are you okay?"}
              </p>
              <span className="ride-detail">
                {safe
                  ? "Monitoring can continue."
                  : "You’ve been away from your saved route."}
              </span>
              <div className="ride-tap">
                <button
                  type="button"
                  disabled={safe}
                  onClick={() => setUserResponded(true)}
                >
                  {safe ? "Acknowledged" : "I’m safe"}
                </button>
              </div>
            </div>
            <span className="ride-home-indicator" aria-hidden="true" />
          </div>
        </div>
      </div>
    </section>
  );
}
