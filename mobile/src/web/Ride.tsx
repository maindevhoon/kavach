import { useEffect, useRef, useState } from "react";
import { createRideFrames, lastRideFrame, ridePoster } from "./RideFrames";

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const easeInOut = (value: number) => value * value * (3 - 2 * value);
const phase = (progress: number, start: number, end: number) =>
  easeInOut(clamp((progress - start) / (end - start)));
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
    const frames = createRideFrames(surface, schedule, scene.clientWidth < 760);
    let active = true;
    let raf = 0;
    let target = 0;
    let smoothed = 0;
    let direction = 1;
    let lastTime = 0;
    let lastProgress = -1;
    let startPosition = 47;
    let endPosition = 47;
    let sectionTop = 0;
    let phoneShown = false;
    let hasTapped = false;
    let from: Corner[] = [];
    let to: Corner[] = [];
    let deviceWidth = 1;
    let deviceHeight = 1;
    let visibleTravel = 1;

    function measureScene() {
      if (!scene || !root || !device || !container) return;
      const filmStyle = getComputedStyle(container);
      startPosition = parseFloat(filmStyle.getPropertyValue("--film-start"));
      endPosition = parseFloat(filmStyle.getPropertyValue("--film-end"));
      const width = scene.clientWidth;
      const height = scene.clientHeight;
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
      visibleTravel = Math.max(1, root.offsetHeight - innerHeight);
      sectionTop = root.getBoundingClientRect().top + scrollY;
      lastProgress = -1;
      measure();
    }

    function schedule() {
      if (active && !raf) raf = requestAnimationFrame(render);
    }

    function render(time: number) {
      if (!scene || !surface) return;
      raf = 0;
      const reduced = motionPreference.matches;
      const elapsed = lastTime ? Math.min(48, time - lastTime) : 16;
      lastTime = time;
      const delta = target - smoothed;
      smoothed +=
        Math.abs(delta) < 0.0008
          ? delta
          : delta * (1 - Math.exp(-elapsed / 38));
      const progress = reduced ? 0.88 : smoothed;
      if (!reduced && target < 1)
        frames?.paint(frameAt(progress), direction, frameAt(target));
      if (progress === lastProgress) return;
      lastProgress = progress;
      if (startPosition !== endPosition) {
        const reframing = phase(progress, 0.19, 0.49);
        surface.style.objectPosition = `${startPosition + (endPosition - startPosition) * reframing}% 50%`;
      }

      const handoff = phase(progress, 0.649, 0.804);
      const black = phase(progress, 0.584, 0.751);
      const reveal = phase(progress, 0.603, 0.731);
      const screenReveal = phase(progress, 0.66, 0.79);
      const pressDepth = reduced
        ? 0
        : phase(progress, 0.87, 0.902) * (1 - phase(progress, 0.908, 0.932));
      scene.style.setProperty("--black", black.toFixed(3));
      scene.style.setProperty("--reveal", reveal.toFixed(3));
      scene.style.setProperty("--screen-reveal", screenReveal.toFixed(3));
      if (device && from.length === 4) {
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
      const tapped = !reduced && progress >= 0.934;
      if (shown !== phoneShown) {
        phoneShown = shown;
        setPhoneVisible(shown);
      }
      if (tapped !== hasTapped) {
        hasTapped = tapped;
        setGestureComplete(tapped);
      }
      if (!reduced && smoothed !== target) schedule();
    }

    function measure() {
      const next = clamp((scrollY - sectionTop) / visibleTravel);
      if (next !== target) direction = Math.sign(next - target);
      target = next;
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

  const safe = userResponded || gestureComplete;
  return (
    <section className="ride" ref={section} aria-label="Kavach check-in film">
      <div className="ride-stage" ref={stage}>
        <div
          className="ride-film"
          ref={film}
          role="img"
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
