import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({ channel: "chrome" });
const url = process.env.KAVACH_WEB_URL ?? "http://localhost:8082";

try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const film = page.locator(".ride-passenger video");
  await page.addInitScript(() => {
    window.seeks = 0;
    document.addEventListener(
      "seeking",
      (event) => {
        if (event.target instanceof HTMLVideoElement) window.seeks++;
      },
      true,
    );
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url);
  await page.waitForFunction(
    () => document.querySelector(".ride-passenger img")?.naturalWidth > 0,
  );
  const title = page.locator(".ride-title-ink");
  assert.equal(
    await title.evaluate((element) => getComputedStyle(element).opacity),
    "1",
  );
  await page.waitForFunction(() =>
    [...document.querySelectorAll(".proof-screens img")].every(
      (image) => image.naturalWidth > 0 && image.currentSrc.endsWith(".webp"),
    ),
  );
  assert.equal(
    await page.locator(".ride-phone").getAttribute("aria-hidden"),
    "true",
  );
  async function scrollRide(progress) {
    await page.evaluate((position) => {
      const distance =
        document.querySelector(".ride").offsetHeight - innerHeight;
      window.scrollTo({ top: distance * position, behavior: "instant" });
    }, progress);
  }

  const cue = page.getByRole("button", { name: "Scroll down", exact: true });
  await scrollRide(0.12);
  await page.waitForFunction(() => {
    const stage = getComputedStyle(document.querySelector(".ride-stage"));
    return (
      Number(stage.getPropertyValue("--title-zoom")) > 3 &&
      Number(stage.getPropertyValue("--title-matte")) === 1
    );
  });
  await scrollRide(0);
  await cue.waitFor();
  await cue.click();

  await page.waitForFunction(
    () =>
      Number(
        getComputedStyle(
          document.querySelector(".ride-stage"),
        ).getPropertyValue("--title-matte"),
      ) === 0,
  );
  assert.equal(
    await page.locator(".ride-phone").getAttribute("aria-hidden"),
    "true",
  );

  // Normal playback must advance with the scroll wheel stationary.
  await page.waitForFunction(
    () => document.querySelector(".ride-passenger video").currentTime > 0,
  );
  const playback = await film.evaluate((video) => ({
    width: video.videoWidth,
    height: video.videoHeight,
    muted: video.muted,
  }));
  assert.deepEqual(playback, { width: 960, height: 540, muted: true });
  await page.waitForFunction(
    () => document.querySelector(".ride-passenger video").currentTime > 0.6,
  );
  const seeks = await page.evaluate(() => window.seeks);
  await scrollRide(0.68);
  await page.waitForFunction(
    () =>
      getComputedStyle(document.querySelector(".ride-closeup")).opacity === "1",
  );
  await scrollRide(0.32);
  await page.waitForFunction(
    () =>
      getComputedStyle(document.querySelector(".ride-closeup")).opacity === "0",
  );
  assert.equal(await page.evaluate(() => window.seeks), seeks);
  await scrollRide(0.9);
  await page
    .locator(".ride-phone")
    .getByRole("button", { name: "I’m safe", exact: true })
    .waitFor();
  await scrollRide(0.99);
  await page.getByText("You’re checked in.", { exact: true }).waitFor();
  await page.reload();
  await cue.waitFor();
  await page.waitForFunction(
    () => scrollY < 2 && document.querySelector(".ride-phone").inert,
  );
  await scrollRide(0);
  await page.waitForFunction(() => {
    const stage = document.querySelector(".ride-stage");
    return (
      Number(getComputedStyle(stage).getPropertyValue("--black")) === 0 &&
      document.querySelector(".ride-phone").inert
    );
  });

  await page.getByRole("link", { name: "Try a replay", exact: true }).click();
  const demo = page.locator("#demos");
  async function checkPlayback(selector, property) {
    const target = demo.locator(selector);
    const changes = await target.evaluate(
      (element, key) =>
        new Promise((resolve) => {
          const positions = new Set();
          const start = performance.now();
          function frame(now) {
            positions.add(getComputedStyle(element)[key]);
            if (now - start < 1000) requestAnimationFrame(frame);
            else resolve(positions.size);
          }
          requestAnimationFrame(frame);
        }),
      property,
    );
    console.log(selector, changes, "positions in one second");
    assert(changes > 12, "Expected smooth interpolation between readings");
    await demo.getByRole("button", { name: "Pause", exact: true }).click();
    await demo.getByText("Replay paused").waitFor();
    const frozen = await target.evaluate(async (element, key) => {
      const before = getComputedStyle(element)[key];
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      return before === getComputedStyle(element)[key];
    }, property);
    assert(frozen, "Pause should hold the current position");
    await demo.getByRole("button", { name: "Resume", exact: true }).click();
  }
  await demo.getByRole("button", { name: "Start replay" }).click();
  await checkPlayback('[data-testid="replay-marker"]', "transform");
  await demo.getByRole("button", { name: "I’m safe", exact: true }).click();
  await demo.getByText("Check-in acknowledged. Alert cancelled.").waitFor();

  await demo.getByRole("button", { name: /Possible fall/ }).click();
  await demo.getByRole("button", { name: "Start replay" }).click();
  await checkPlayback(".motion-bars .recorded", "clipPath");
  await demo.getByRole("button", { name: "I’m safe", exact: true }).waitFor();

  await demo.getByRole("button", { name: /Check-in I’m safe/ }).click();
  await demo.getByRole("button", { name: "Start check-in" }).click();
  await demo.getByRole("button", { name: "I’m safe", exact: true }).click();
  await demo.getByText("Check-in acknowledged. Alert cancelled.").waitFor();

  await demo.getByRole("button", { name: /Missed check-in/ }).click();
  await demo.getByRole("button", { name: "Start check-in" }).click();
  await demo.getByRole("button", { name: "Skip to deadline" }).click();
  await demo
    .getByText("Response window closed. Test alert recorded.")
    .waitFor();

  await page.setViewportSize({ width: 390, height: 844 });
  // The intro must still progress on a cold mobile visit without a video.
  await page.route("**/kavach/film/*.mp4", (route) => route.abort());
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await cue.waitFor();
  await scrollRide(0.3);
  await page.waitForFunction(
    () => document.querySelector(".ride-passenger img").naturalWidth > 0,
  );
  await scrollRide(0.68);
  await page.waitForFunction(() => {
    const image = document.querySelector(".ride-closeup");
    return image.naturalWidth > 0 && getComputedStyle(image).opacity === "1";
  });
  await scrollRide(0.9);
  await page
    .locator(".ride-phone")
    .getByRole("button", { name: "I’m safe", exact: true })
    .waitFor();
  await scrollRide(0);
  await cue.waitFor();
  await page.unroute("**/kavach/film/*.mp4");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(url);
  await cue.waitFor();
  assert(
    await page
      .locator(".ride-phone")
      .evaluate((phone) => phone.getBoundingClientRect().top >= innerHeight),
  );
  await cue.click();
  await page
    .locator(".ride-phone")
    .getByRole("button", { name: "I’m safe", exact: true })
    .click();
  await page.getByText("You’re checked in.", { exact: true }).waitFor();
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.goto(new URL("#download", url).href);
  await page.reload();
  const qr = page.getByAltText("QR code for the Kavach Android APK");
  const unavailable = page.getByText("The APK is unavailable on this host.", {
    exact: false,
  });
  await qr.or(unavailable).waitFor();
  if (await qr.isVisible()) {
    await page
      .getByRole("link", { name: "Download APK", exact: true })
      .waitFor();
  }
  assert.deepEqual(errors, []);
  console.log("Kavach opening, four demos and mobile layout passed.");
} finally {
  await browser.close();
}
