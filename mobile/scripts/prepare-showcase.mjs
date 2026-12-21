import { readdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import QRCode from "qrcode";

const bundles = await readdir(
  new URL("../dist/_expo/static/js/web/", import.meta.url),
);
const showcaseBundle = bundles.find((file) => /^Site-[\da-f]+\.js$/.test(file));

// API-backed web exports do not include the showcase chunk.
if (showcaseBundle) {
  const index = new URL("../dist/index.html", import.meta.url);
  const html = await readFile(index, "utf8");
  const root = '<div id="root"></div>';
  if (!html.includes(root))
    throw new Error("Expo web root is missing from index.html.");

  const apkUrl = process.env.EXPO_PUBLIC_APK_URL?.trim();
  const qrPath = "/kavach/apk-qr.png";
  const hasConfiguredApk =
    apkUrl && /^https?:\/\//i.test(apkUrl) && URL.canParse(apkUrl);
  if (hasConfiguredApk) {
    await QRCode.toFile(
      fileURLToPath(new URL(`../dist${qrPath}`, import.meta.url)),
      new URL(apkUrl).href,
      {
        width: 296,
        margin: 4,
        errorCorrectionLevel: "M",
        color: { dark: "#251e19", light: "#FFFFFF" },
      },
    );
  }
  const head = `
    <link rel="preload" as="script" href="/_expo/static/js/web/${showcaseBundle}">
    ${hasConfiguredApk ? `<meta name="kavach-apk-qr" content="${qrPath}">` : ""}
    <script>
      if (location.hash) document.documentElement.setAttribute("data-section-link", "");
      const earlyImage = location.hash === "#download"
        ? document.querySelector('meta[name="kavach-apk-qr"]')?.content
        : !location.hash && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "/kavach/film/keyframes.avif" : null;
      if (earlyImage && !location.hash) {
        const film = document.createElement("link");
        film.rel = "preload";
        film.as = "fetch";
        film.crossOrigin = "anonymous";
        film.href = "/kavach/film/ride-v1.mp4";
        document.head.append(film);
      }
      if (earlyImage) {
        const preload = document.createElement("link");
        preload.rel = "preload";
        preload.as = "image";
        preload.href = earlyImage;
        preload.fetchPriority = location.hash ? "low" : "high";
        document.head.append(preload);
      }
    </script>
    <style>
      #opening-poster { position: fixed; inset: 0; z-index: 5; overflow: hidden; height: 100svh; background: #111; isolation: isolate; }
      #opening-poster img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 47% 50%; }
      @media (max-aspect-ratio: 1/1) { #opening-poster img { object-position: 59% 50%; } }
      [data-section-link] #opening-poster { display: none; }
    </style>`;
  const poster = `<div id="opening-poster" aria-hidden="true">
      <img src="/kavach/film/poster.webp" width="960" height="540" fetchpriority="high" alt="">
      <div class="ride-title-cutout"><span class="ride-title-word">KAVACH</span></div>
      <div class="ride-title-ink"><span class="ride-title-word">KAVACH</span></div>
    </div>`;
  await writeFile(
    index,
    html
      .replace(
        /<title>.*?<\/title>/,
        "<title>Kavach | A check-in for the way home</title>",
      )
      .replace("</head>", `${head}\n  </head>`)
      .replace(root, `${poster}\n    ${root}`),
  );
}
