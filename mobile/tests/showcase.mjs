import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({ channel: "chrome" });
const url = process.env.KAVACH_WEB_URL ?? "http://localhost:8082";

try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url);
  await page.waitForFunction(
    () => document.querySelector(".ride-film img")?.naturalWidth > 0,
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

  await scrollRide(0.86);
  await page
    .locator(".ride-phone")
    .getByRole("button", { name: "I’m safe", exact: true })
    .waitFor();
  await scrollRide(0.99);
  await page.getByText("You’re checked in.", { exact: true }).waitFor();
  await scrollRide(0);
  await page.waitForFunction(() => {
    const stage = document.querySelector(".ride-stage");
    return (
      Number(getComputedStyle(stage).getPropertyValue("--black")) === 0 &&
      document.querySelector(".ride-phone").inert
    );
  });

  const demo = page.locator("#demos");
  await demo.getByRole("button", { name: "Start replay" }).click();
  await demo.getByRole("button", { name: "I’m safe", exact: true }).click();
  await demo.getByText("Check-in acknowledged. Alert cancelled.").waitFor();

  await demo.getByRole("button", { name: /Possible fall/ }).click();
  await demo.getByRole("button", { name: "Start replay" }).click();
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
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(url);
  await page
    .locator(".ride-phone")
    .getByRole("button", { name: "I’m safe", exact: true })
    .waitFor();
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
  console.log("Kavach opening, four demos and mobile layout passed.");
} finally {
  await browser.close();
}
