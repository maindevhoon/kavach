import { it, expect } from "vitest";
import { motions, motionDetector, motionReplay } from "./motion";
import { districts } from "./civic";
for (const m of motions)
  it("motion replay " + m, () => {
    const detector = motionDetector();
    const events = motionReplay(m).map(detector);
    expect(events.filter((e) => e === "Check in")).toHaveLength(
      m === "Possible fall" ? 1 : 0,
    );
  });
it("hides all metrics for small groups in both periods", () => {
  for (const week of [0, 1]) {
    const hidden = districts(week).filter((d) => !d.sessions);
    expect(hidden.length).toBe(1);
    expect(Object.keys(hidden[0])).toEqual(["name"]);
  }
});
