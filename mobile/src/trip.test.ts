import { describe, it, expect } from "vitest";
import { detector, distance, replay, route, Scenario } from "./route";
import { mockApi } from "./api";

describe("commute", () => {
  for (const s of [
    "Usual",
    "Traffic",
    "Weak GPS",
    "Detour",
    "Unknown",
  ] as Scenario[]) {
    it(s, () => {
      const d = detector();
      const events = replay(s).map((f) => d.read(f, s));
      expect(events.includes("Check in")).toBe(
        s === "Detour" || s === "Unknown",
      );
      if (s === "Traffic") expect(events).toContain("Traffic diversion");
      if (s === "Weak GPS") expect(events).toContain("Weak GPS");
    });
  }
  it("measures to the segment in metres", () => {
    expect(distance([130, 188], route)).toBe(80);
  });
  it("requires continuous reliable samples, including after stale and invalid readings", () => {
    const d = detector();
    const read = (at: number, accuracy = 8, now = at) =>
      d.read({ at, point: [240, 208], accuracy }, "Detour", now);
    for (const t of [0, 10, 20, 30, 40, 50]) expect(read(t)).toBe("Off route");
    expect(read(40)).toBe("Weak GPS");
    expect(read(60, 70)).toBe("Weak GPS");
    expect(read(70, 8, 100)).toBe("Weak GPS");
    for (const t of [80, 90, 100, 110, 120, 140, 150, 160, 170, 180, 190])
      expect(read(t)).toBe("Off route");
    expect(read(200)).toBe("Check in");
    d.safe(200);
    expect(read(210)).toBe("Checked in");
    d.read({ point: route[0], at: 220, accuracy: 5 }, "Detour");
    expect(read(230)).toBe("Off route");
  });
  it("limits the traffic grace period", () => {
    const d = detector();
    for (let at = 0; at <= 90; at += 10)
      expect(d.read({ at, point: [240, 208], accuracy: 5 }, "Traffic")).toBe(
        at === 90 ? "Check in" : "Traffic diversion",
      );
  });
});
describe("local service", () => {
  const input = { requestId: "s", mode: "COMMUTE", consent: true } as const;
  const event = { requestId: "e", kind: "DETOUR" } as const;
  it("enforces consent", async () => {
    await expect(
      mockApi().start({ ...input, consent: false }),
    ).rejects.toThrow();
  });
  for (const action of ["HELP", "SAFE", "LATE", "STOP"] as const) {
    it(action, async () => {
      let now = 0;
      const api = mockApi(() => now);
      await api.start(input);
      const first = await api.create("s", event);
      expect(await api.create("s", event)).toEqual(first);
      await expect(
        api.create("s", { ...event, requestId: "other" }),
      ).rejects.toThrow();
      now = action === "LATE" ? 30000 : 29000;
      if (action === "STOP") await api.stop("s", { requestId: "stop" });
      else
        await api.respond("e", {
          requestId: "r",
          action: action === "HELP" ? "HELP" : "SAFE",
        });
      now = 35000;
      expect((await api.get("e")).state).toBe(
        action === "SAFE" || action === "STOP" ? "CANCELLED" : "PUBLISHED",
      );
    });
  }
  it("publishes manual help immediately", async () => {
    const api = mockApi();
    await api.start(input);
    expect(
      (await api.create("s", { ...event, kind: "MANUAL_HELP" })).state,
    ).toBe("PUBLISHED");
  });
});
