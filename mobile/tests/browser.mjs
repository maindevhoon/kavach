import { chromium } from "playwright";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(45000);
  const click = (t) => p.getByText(t, { exact: true }).last().click();
  const wait = (t) => p.getByText(t, { exact: true }).last().waitFor();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://localhost:8082");
  await wait("Local API");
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
  await click("Usual route");
  await click("Unexpected detour");
  await click("Allow simulated check-ins for this trip");
  await click("Start trip");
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
