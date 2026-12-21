import { useEffect, useLayoutEffect, useState } from "react";
import QRCode from "qrcode";
import { Demos } from "./Demos";
import { Ride } from "./Ride";
import "./site.css";

const repo = "https://github.com/maindevhoon/kavach";

function Download() {
  const [download, setDownload] = useState<{
    url: string;
    qr: string;
    local: boolean;
  }>();
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const configured = process.env.EXPO_PUBLIC_APK_URL?.trim();
    void (async () => {
      try {
        const url = new URL(
          configured || "/Kavach-Ghar.apk",
          window.location.origin,
        );
        if (url.protocol !== "https:" && url.protocol !== "http:") return;
        if (!configured) {
          const response = await fetch(url, {
            method: "HEAD",
            signal: controller.signal,
          });
          if (
            !response.ok ||
            response.headers.get("content-type")?.includes("text/html")
          )
            return;
        }
        const qr = await QRCode.toDataURL(url.href, {
          width: 296,
          margin: 4,
          errorCorrectionLevel: "M",
          color: { dark: "#251e19", light: "#FFFFFF" },
        });
        if (!controller.signal.aborted)
          setDownload({
            url: url.href,
            qr,
            local:
              url.protocol === "http:" &&
              /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|127\.|localhost$)/.test(
                url.hostname,
              ),
          });
      } catch {
        // The build guide remains available when a hosted APK is absent.
      } finally {
        if (!controller.signal.aborted) setLoaded(true);
      }
    })();
    return () => controller.abort();
  }, []);

  return (
    <section id="download" className="section download">
      <div className="wrap download-panel">
        <div>
          <p className="meta">Standalone Android app</p>
          <h2>
            Install Kavach
            <br />
            on Android.
          </h2>
          <p>
            The signed standalone APK includes native GPS and motion monitoring.
            Start a session yourself and manage it from the ongoing Android
            notification.
          </p>
          <div className="download-actions">
            {download && (
              <a className="button primary" href={download.url} download>
                Download APK{" "}
                <span className="site-icon icon-download" aria-hidden="true" />
              </a>
            )}
            <a
              className="button secondary"
              href={repo + "/blob/main/docs/android.md"}
            >
              Android build guide{" "}
              <span className="site-icon icon-external" aria-hidden="true" />
            </a>
          </div>
        </div>
        {download ? (
          <figure className="qr">
            <a
              href={download.url}
              download
              aria-label="Download the Kavach Android APK"
            >
              <img
                width="220"
                height="220"
                src={download.qr}
                alt="QR code for the Kavach Android APK"
              />
            </a>
            <figcaption>
              Scan with your Android phone.{" "}
              {download.local && "Connect it to the same Wi-Fi network."}
            </figcaption>
          </figure>
        ) : (
          <p className="download-status" role="status">
            {loaded
              ? "The APK is unavailable on this host. Use the Android build guide to create it."
              : "Checking for the Android download…"}
          </p>
        )}
      </div>
    </section>
  );
}

export default function WebApp() {
  useLayoutEffect(() => {
    if (location.hash) {
      document
        .getElementById(location.hash.slice(1))
        ?.scrollIntoView({ behavior: "instant" });
      return;
    }
    const navigation = performance.getEntriesByType("navigation")[0] as
      PerformanceNavigationTiming | undefined;
    if (navigation?.type !== "reload") return;

    const restoration = history.scrollRestoration;
    history.scrollRestoration = "manual";
    scrollTo({ top: 0, behavior: "instant" });
    let frame = 0;
    const restore = () => {
      frame = requestAnimationFrame(() => {
        history.scrollRestoration = restoration;
      });
    };
    if (document.readyState === "complete") restore();
    else window.addEventListener("pageshow", restore, { once: true });

    return () => {
      window.removeEventListener("pageshow", restore);
      cancelAnimationFrame(frame);
      history.scrollRestoration = restoration;
    };
  }, []);

  useEffect(() => {
    document.title = "Kavach | A check-in for the way home";
  }, []);
  return (
    <div className="website">
      <a href="#about" className="skip-link">
        Skip the opening film
      </a>
      <Ride />
      <header className="site-header">
        <div className="wrap site-nav">
          <a href="#about" className="site-logo">
            KAVACH
          </a>
          <nav aria-label="Main navigation">
            <a href="#demos">Demos</a>
            <a href="#team">Team</a>
            <a href="#build">Build notes</a>
          </nav>
          <a href="#download" className="button primary">
            Get the APK{" "}
            <span className="site-icon icon-down" aria-hidden="true" />
          </a>
        </div>
      </header>
      <main>
        <section id="about" className="section about">
          <div className="wrap about-grid">
            <div className="about-copy">
              <p className="meta">On-device safety check-ins</p>
              <h1>
                A <span>check-in</span> when something changes.
              </h1>
              <p className="about-lead">
                Save a route you take regularly. If your phone detects a
                sustained detour or a possible fall during a session, Kavach
                asks whether you’re okay.
              </p>
              <div className="about-links">
                <a className="button primary" href="#demos">
                  Try a replay{" "}
                  <span className="site-icon icon-down" aria-hidden="true" />
                </a>
                <a className="text-link" href="#download">
                  Get the Android app{" "}
                  <span className="site-icon icon-down" aria-hidden="true" />
                </a>
              </div>
              <p className="product-note">
                Opt-in monitoring. Raw location and motion readings stay on the
                phone.
              </p>
            </div>
            <figure className="product-proof">
              <div className="proof-screens">
                <img
                  src="/kavach/product/saferoute-540.webp"
                  srcSet="/kavach/product/saferoute-324.webp 324w, /kavach/product/saferoute-540.webp 540w"
                  sizes="(max-width: 600px) 42vw, 245px"
                  alt="Kavach Android route replay with a map and traffic alert"
                  width="540"
                  height="1200"
                  decoding="async"
                />
                <img
                  src="/kavach/product/check-in-540.webp"
                  srcSet="/kavach/product/check-in-324.webp 324w, /kavach/product/check-in-540.webp 540w"
                  sizes="(max-width: 600px) 42vw, 245px"
                  alt="Kavach Android safety check-in with a countdown and I’m safe button"
                  width="540"
                  height="1200"
                  decoding="async"
                />
              </div>
              <figcaption className="meta">
                Android app · Route replay and safety check-in
              </figcaption>
            </figure>
          </div>
        </section>
        <section className="project-facts" aria-labelledby="detection-title">
          <div className="wrap">
            <div className="section-heading">
              <h2 id="detection-title">When Kavach checks in</h2>
              <p>
                SafeRoute compares GPS readings with a saved route. Sahara looks
                for an impact followed by a change in orientation and sustained
                stillness.
              </p>
            </div>
            <div className="fact-grid">
              {[
                [
                  "150 m",
                  "Base route corridor. GPS uncertainty adds a margin.",
                ],
                ["60 s", "Time outside the corridor before a route check-in."],
                ["30 s", "Window to respond when a check-in appears."],
                [
                  "5 min",
                  "Pause before repeat prompts after an acknowledgement.",
                ],
              ].map(([number, detail]) => (
                <div className="fact" key={detail}>
                  <strong>{number}</strong>
                  <span>{detail}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
        <Demos />
        <section id="team" className="section team">
          <div className="wrap">
            <div className="section-heading">
              <h2>Project team</h2>
            </div>
            <div className="credits">
              <div>
                <h3>Devbrat Nayak</h3>
                <p>Android, design and AWS SAM CLI</p>
              </div>
              <div>
                <h3>Aryan Ajmani</h3>
                <p>Backend and AWS infrastructure</p>
              </div>
            </div>
          </div>
        </section>
        <section id="build" className="section notes">
          <div className="wrap">
            <div className="section-heading">
              <h2>Build notes</h2>
              <p>
                The Android build handles sensing. The SAM demo exercises cloud
                check-in logic with example requests.
              </p>
            </div>
            <div className="note-grid">
              {[
                [
                  "Sensors on Android",
                  "React Native and Expo render the app. A Kotlin foreground service runs GPS and motion monitoring during user-started sessions.",
                  "/blob/main/docs/android.md",
                ],
                [
                  "A timed check-in",
                  "AWS SAM CLI runs the Node.js Lambda handler. The demo shows how an acknowledgement cancels a pending incident and how a timeout records a test alert.",
                  "/blob/main/docs/sam-demo.md",
                ],
                [
                  "AWS architecture",
                  "The reference stack uses API Gateway for requests, DynamoDB for incident state, Step Functions for deadlines and SNS for test email.",
                  "/blob/main/infra/template.yaml",
                ],
              ].map(([title, detail, href]) => (
                <a href={repo + href} key={title} className="note">
                  <h3>{title}</h3>
                  <p>{detail}</p>
                  <span
                    className="site-icon icon-external note-arrow"
                    aria-hidden="true"
                  />
                </a>
              ))}
            </div>
          </div>
        </section>
        <Download />
      </main>
      <footer className="site-footer">
        <div className="wrap">
          <div className="footer-links">
            <a href="#about" className="site-logo">
              KAVACH
            </a>
            <a href="#demos">Demos</a>
            <a href="#download">Android APK</a>
            <a href={repo} className="footer-external">
              GitHub{" "}
              <span className="site-icon icon-external" aria-hidden="true" />
            </a>
          </div>
          <p>
            Kavach is an experimental safety companion. It cannot summon
            emergency services.
          </p>
        </div>
      </footer>
    </div>
  );
}
