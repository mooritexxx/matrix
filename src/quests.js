// The viewer and the Worker share the board and reward rules. Only the Worker
// advances progress, using its clock and the published registry.
export const interval = 600;
export const dailyGold = 10;
export const dailyTreasure = 2;
export const quests = [
  {
    id: "pioneer",
    title: "Pioneer",
    target: 1,
    objective: "Publish your first build",
    reward: "Scout avatar",
  },
  {
    id: "treasure",
    title: "Treasure Hunter",
    target: 10,
    objective: "Collect coins on 10 different plots",
    reward: "Second plot slot",
  },
];
export const slotFor = (seconds) => Math.floor(seconds / interval);

// One coin per 3×3 region. Every nine turns cover the entire island once.
// An island-specific permutation gives each region a different path.
export function drops(slot, zone) {
  return Array.from({ length: 9 }, (_, region) => {
    const seed =
      (Math.imul(zone + 1, 16777619) ^ Math.imul(region + 1, 2654435761)) >>> 0;
    const stride = [1, 2, 4, 5, 7, 8][seed % 6];
    const cell = ((seed >>> 8) + stride * slot) % 9;
    const x = zone * 12 - 4 + (region % 3) * 3 + (cell % 3);
    const z = -4 + Math.floor(region / 3) * 3 + Math.floor(cell / 3);
    return x + "_" + z;
  });
}

export function progress(state, slot, home = null) {
  const s = state ?? {};
  const today = s.day === Math.floor((slot * interval) / 86400);
  const counts = {
    pioneer: home ? 1 : 0,
    treasure: s.treasure?.length ?? 0,
  };
  const second = counts.treasure >= quests[1].target;
  return {
    counts,
    gold: s.gold ?? 0,
    goldToday: today ? s.goldToday : 0,
    treasureToday: today ? s.treasureToday : 0,
    checkedIn: s.slot === slot,
    earnedThisTurn: s.slot === slot ? (s.flight?.earned ?? 0) : 0,
    race:
      s.race?.slot === slot
        ? {
            status: s.flight.stopped ? "retry" : "racing",
            target: s.flight.to,
            position: s.race.position ?? s.flight.origin,
            arrives: s.flight.stopped ? null : s.flight.arrives,
          }
        : null,
    slots: second ? 2 : 1,
    avatar: home ? "scout" : null,
    home,
    checkIns: s.checkIns ?? 0,
    location: s.location ?? home,
    treasurePlots: s.treasure ?? [],
    collectedToday: today ? s.collected : [],
  };
}

export function advanceQuest(old, slot, destination, value) {
  if (old && old.slot >= slot) return old;
  const day = Math.floor((slot * interval) / 86400);
  const s = { ...old, slot, day, checkIns: (old?.checkIns ?? 0) + 1 };
  delete s.race;
  if (old?.day !== day)
    Object.assign(s, { goldToday: 0, treasureToday: 0, collected: [] });
  s.treasure ??= [];
  s.gold ??= 0;
  if (!destination) return s;
  s.location = destination;
  if (value && s.goldToday < dailyGold && !s.collected.includes(destination)) {
    const earned = Math.min(value, dailyGold - s.goldToday);
    s.gold += earned;
    s.goldToday += earned;
    s.collected = [...s.collected, destination];
    if (
      s.treasure.length < quests[1].target &&
      s.treasureToday < dailyTreasure &&
      !s.treasure.includes(destination)
    ) {
      s.treasure = [...s.treasure, destination];
      s.treasureToday++;
    }
  }
  return s;
}
