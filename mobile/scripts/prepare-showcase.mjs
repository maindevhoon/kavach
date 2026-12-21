import { readdir, readFile, writeFile } from "node:fs/promises";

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

  const head = `
    <link rel="preload" as="script" href="/_expo/static/js/web/${showcaseBundle}">
    <script>if (location.hash) document.documentElement.setAttribute("data-section-link", "");</script>
    <style>
      #opening-poster { position: fixed; inset: 0; z-index: 5; display: block; width: 100%; height: 100svh; object-fit: cover; object-position: 47% 50%; background: #111; }
      @media (max-aspect-ratio: 1/1) { #opening-poster { object-position: 59% 50%; } }
      [data-section-link] #opening-poster { display: none; }
    </style>`;
  const poster =
    '<img id="opening-poster" src="/kavach/film/poster.webp" width="960" height="540" fetchpriority="high" alt="">';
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
