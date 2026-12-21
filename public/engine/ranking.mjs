// The careers a student chose themselves, up to five, from the cards shown. Their choice, not a score.

export const RANK_COUNT = 5;

// Careers a student wants to come back to. Kept apart from the ranking on purpose: nothing in
// the engine reads it, so saving a career cannot change a score, a card or the report.
export function createSaved(cardIds, already = []) {
  let saved = already.filter((id) => cardIds.includes(id));
  return {
    ids: () => [...saved],
    has: (id) => saved.includes(id),
    /** Returns "saved", "removed" or "unknown". */
    toggle(id) {
      if (!cardIds.includes(id)) return "unknown";
      if (saved.includes(id)) { saved = saved.filter((x) => x !== id); return "removed"; }
      saved.push(id);
      return "saved";
    },
  };
}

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
