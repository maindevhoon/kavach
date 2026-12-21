import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(45000);
  const click = (t) => p.getByText(t, { exact: true }).last().click();
  const wait = (t) => p.getByText(t, { exact: true }).last().waitFor();
  const checkMovement = async (id) => {
    const positions = await p.getByTestId(id).evaluate(
      (marker) =>
        new Promise((resolve) => {
          const start = performance.now();
          const seen = new Set();
          function sample(now) {
            seen.add(marker.getBoundingClientRect().x.toFixed(2));
            if (now - start < 1500) requestAnimationFrame(sample);
            else resolve(seen.size);
          }
          requestAnimationFrame(sample);
        }),
    );
    console.log(id, positions, "positions in 1.5s");
    assert(positions > 20, id + " should move between replay samples");
  };
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://localhost:8082");
  await wait("Local API");
  const start = p.getByRole("button", { name: "Start trip" });
  for (const [width, height] of [
    [1366, 768],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height });
    // The title exists in both layouts. Let the resize commit before
    // measuring buttons that remount when the desktop breakpoint changes.
    await p.evaluate(
      () =>
        new Promise((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(resolve));
        }),
    );
    await p.getByText("Heading home").waitFor();
    const button = await start.boundingBox();
    const tabs = await p.getByRole("button", { name: "Sahara" }).boundingBox();
    assert(
      button && tabs && button.y >= 0 && button.y + button.height <= tabs.y,
      `Start trip should be visible above the navigation at ${width}x${height}`,
    );
  }
  await p.getByRole("button", { name: "Menu" }).click();
  await click("Civic");
  await click("Last week");
  await wait("Hidden · fewer than 10 participants");
  await click("Sahara");
  await click("Allow motion replay and sensor indicator");
  await p.context().setOffline(true);
  await click("Start motion check");
  await wait("Alert not armed. Check the connection and try starting again.");
  await p.context().setOffline(false);
  await click("Start motion check");
  await checkMovement("motion-cursor");
  await click("Pause");
  await wait("Resume");
  const cursor = p.getByTestId("motion-cursor");
  const pausedX = await cursor.evaluate(
    (node) => node.getBoundingClientRect().x,
  );
  await p.waitForFunction(() =>
    document
      .getAnimations()
      .every((animation) => animation.playState !== "running"),
  );
  assert.equal(
    await cursor.evaluate((node) => node.getBoundingClientRect().x),
    pausedX,
  );
  await click("Resume");
  await wait("Are you okay?");
  await p.context().setOffline(true);
  await click("I'm safe");
  await wait(
    "Could not confirm the alert status. A timer may still be running.",
  );
  await p.context().setOffline(false);
  await p.getByText("Are you okay?").waitFor({ state: "hidden" });
  await wait("Resume");
  await click("End session");
  await wait("Start motion check");
  console.log("Offline registration and cancellation recovery passed");
  await click("Allow motion replay and sensor indicator");
  await click("Start motion check");
  await wait("Are you okay?");
  await wait("Alert simulated");
  await click("End session");
  console.log("Motion timeout passed");
  await click("SafeRoute");
  await p.getByRole("button", { name: "Scenario: Usual route" }).click();
  await click("Unexpected detour");
  await click("Start trip");
  await click("Allow for this trip");
  // A jumping marker only changes position once per 850 ms fix.
  await checkMovement("replay-marker");
  await wait("Are you okay?");
  await click("Get help");
  await wait("Alert simulated");
  await click("End trip");
  await wait("Start trip");
  if (errors.length) throw Error(errors.join(", "));
  console.log("Detour and immediate escalation passed");
} catch (e) {
  console.error(
    await browser.contexts()[0].pages()[0].locator("body").innerText(),
  );
  throw e;
} finally {
  await browser.close();
}
