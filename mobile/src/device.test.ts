import { expect, it } from "vitest";
import {
  liveMotion,
  append,
  usable,
  corridor,
  reliable,
  Track,
} from "./device";
const fix = (at: number, latitude = 12) => ({
  latitude,
  longitude: 77,
  accuracy: 10,
  at,
});
const track = [0, 1, 2, 3, 4].reduce<Track | null>(
  (t, i) => append(t, fix(i * 2000, 12 + i * 0.0003)),
  null,
)!;
it("rejects weak, stale or missing GPS and short routes", () => {
  expect(usable(track)).toBe(true);
  expect(usable(append(null, fix(0)))).toBe(false);
  expect(reliable({ ...fix(0), accuracy: null }, 0)).toBe(false);
  expect(reliable(fix(0), 16000)).toBe(false);
  expect(reliable({ ...fix(0), accuracy: 60 }, 0)).toBe(false);
});
it("requires continuous off-route fixes and handles a gap", () => {
  const read = corridor(track);
  expect(read(fix(0, 12.0004), 0).status).toBe("On route");
  for (let i = 1; i <= 7; i++)
    expect(read(fix(i * 10000, 12.004), i * 10000).status).toBe(
      i === 7 ? "Check in" : "Off route",
    );
  expect(read(fix(95000, 12.004), 95000).status).toBe("Off route");
});
function trial(rotate = true, spin = 0, gap = false) {
  const read = liveMotion(),
    events = [];
  for (let at = 0; at < 13000; at += 40) {
    if (gap && at > 4000 && at < 5000) continue;
    const x = rotate && at > 1000 ? 1 : 0;
    events.push(
      read(
        { x, y: 0, z: at === 1000 ? 3 : 1 - x, at },
        spin && at > 3000 ? spin : 0,
      ),
    );
  }
  return events.filter((x) => x === "Check in").length;
}
it("detects a single possible fall with or without a gyro", () =>
  expect(trial()).toBe(1));
it("suppresses rotation, gaps and unchanged orientation", () => {
  expect(trial(false)).toBe(0);
  expect(trial(true, 1)).toBe(0);
  expect(trial(true, 0, true)).toBe(0);
});
