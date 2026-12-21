import { useEffect, useRef, useState } from "react";

const lastFrame = 169;
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const easeInOut = (value: number) => value * value * (3 - 2 * value);
const phase = (progress: number, start: number, end: number) =>
  easeInOut(clamp((progress - start) / (end - start)));
const framePath = (index: number) =>
  "/kavach/ride/" + String(index).padStart(3, "0") + ".jpg";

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
  const phone = useRef<HTMLDivElement>(null);
  const [phoneVisible, setPhoneVisible] = useState(false);
  const [gestureComplete, setGestureComplete] = useState(false);
  const [userResponded, setUserResponded] = useState(false);

  useEffect(() => {
    const root = section.current;
    const scene = stage.current;
    const container = film.current;
    const device = phone.current;
    if (!root || !scene || !container || !device) return;

    const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
    const ready = new Map<number, HTMLImageElement>();
    const pending = new Set<number>();
    const failed = new Set<number>();
    let active = true;
    let raf = 0;
    let target = 0;
    let smoothed = 0;
    let displayed = 0;
    let requested = 0;
    let direction = 1;
    let lastTime = 0;
    let phoneShown = false;
    let hasTapped = false;
    let from: Corner[] = [];
    let to: Corner[] = [];
    let deviceWidth = 1;
    let deviceHeight = 1;
    let visibleTravel = 1;

    function measureScene() {
      if (!scene || !root || !device) return;
      const width = scene.clientWidth;
      const height = scene.clientHeight;
      const cover = Math.max(width / 960, height / 540);
      deviceWidth = Math.max(device.offsetWidth, 1);
      deviceHeight = Math.max(device.offsetHeight, 1);
      const originX = (width - 960 * cover) * 0.47 - (width - deviceWidth) / 2;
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
      measure();
    }

    function schedule() {
      if (active && !raf) raf = requestAnimationFrame(render);
    }

    function prepare(index: number) {
      if (
        index < 0 ||
        index > lastFrame ||
        ready.has(index) ||
        pending.has(index) ||
        failed.has(index)
      )
        return;
      pending.add(index);
      const image = new Image();
      image.alt = "";
      image.src = framePath(index);
      void image
        .decode()
        .then(() => {
          if (!active) return;
          if (
            Math.abs(index - requested) <= 16 ||
            index === lastFrame ||
            index === 0
          ) {
            ready.set(index, image);
          }
          schedule();
        })
        .catch(() => failed.add(index))
        .finally(() => pending.delete(index));
    }

    function render(time: number) {
      if (!scene || !container) return;
      raf = 0;
      const reduced = motionPreference.matches;
      const elapsed = lastTime ? Math.min(48, time - lastTime) : 16;
      lastTime = time;
      const delta = target - smoothed;
      smoothed +=
        Math.abs(delta) < 0.0008
          ? delta
          : delta * (1 - Math.exp(-elapsed / 85));
      const progress = reduced ? 0.88 : smoothed;
      requested = Math.round(clamp(progress / 0.58) * lastFrame);
      prepare(requested);
      const image = ready.get(requested);
      if (image && requested !== displayed) {
        container.replaceChildren(image);
        displayed = requested;
      }

      for (const key of ready.keys()) {
        if (
          key !== displayed &&
          key !== 0 &&
          key !== lastFrame &&
          Math.abs(key - requested) > 13
        ) {
          ready.delete(key);
        }
      }
      for (let step = 1; step <= 8 && pending.size < 10; step++) {
        prepare(requested + step * (step % 3 === 0 ? -direction : direction));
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
      if (!root) return;
      const next = clamp(-root.getBoundingClientRect().top / visibleTravel);
      if (next !== target) direction = Math.sign(next - target);
      target = next;
      schedule();
    }

    prepare(0);
    prepare(lastFrame);
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measureScene);
    motionPreference.addEventListener("change", measureScene);
    measureScene();
    return () => {
      active = false;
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
          <img alt="" src={framePath(0)} fetchPriority="high" />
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
