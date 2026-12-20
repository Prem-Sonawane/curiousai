// The student's own top five, chosen from the cards shown. Their choice, not a score.

export const RANK_COUNT = 5;

export function createRanking(cardIds) {
  let ranked = [];
  return {
    ids: () => [...ranked],
    /** Adds at the end, or removes if already there. Returns "added", "removed", "full" or "unknown". */
    toggle(id) {
      if (!cardIds.includes(id)) return "unknown";
      if (ranked.includes(id)) { ranked = ranked.filter((x) => x !== id); return "removed"; }
      if (ranked.length >= RANK_COUNT) return "full";
      ranked.push(id);
      return "added";
    },
    /** step -1 moves up, +1 moves down. Returns whether anything moved. */
    move(id, step) {
      const from = ranked.indexOf(id);
      const to = from + step;
      if (from < 0 || to < 0 || to >= ranked.length) return false;
      [ranked[from], ranked[to]] = [ranked[to], ranked[from]];
      return true;
    },
    reset() { ranked = []; },
    isComplete: () => ranked.length === RANK_COUNT,
  };
}
