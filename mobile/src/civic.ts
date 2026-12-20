const groups = [
  {
    name: "Bengaluru East",
    counts: [
      [43, 90, 22],
      [52, 80, 16],
    ],
  },
  {
    name: "Bengaluru South",
    counts: [
      [33, 72, 6],
      [28, 68, 9],
    ],
  },
  {
    name: "Bengaluru North",
    counts: [
      [21, 58, 9],
      [9, 19, 7],
    ],
  },
  {
    name: "Bengaluru West",
    counts: [
      [7, 16, 4],
      [28, 55, 13],
    ],
  },
];
export function districts(week: number) {
  return groups.map(({ name, counts }) => {
    const [people, sessions, events] = counts[week];
    return people < 10
      ? { name }
      : { name, sessions, events, rate: Math.round((100 * events) / sessions) };
  });
}
