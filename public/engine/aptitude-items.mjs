// The Career Reasoning Activity. ITEM_BANK holds 24 drafted questions, 4 in each of 6 domains.
// Students see ITEMS: a fixed form of 10 of them (FORM_PLAN), 2 in each of four domains and 1 in
// each of the other two. The other 14 stay in the bank for review and for later forms.
//
// NOT READY FOR STUDENTS. Every item is an unreviewed draft, and the 10-question form has not
// been tried with students. Two qualified people must approve each item first. See
// APTITUDE_CONTENT_REVIEW.md, which a test keeps in step.
//
// Answers are visible to anyone who reads this file in a browser. That is acceptable
// only because the activity is low-stakes: it is not an exam and decides nothing.
//
// `figure` is a small grid drawn from text: "X" is a filled square, "." an empty one.

import { APTITUDES } from "./vocabulary.mjs";

export const FORM_VERSION = "form-2-draft";

const OPTION_IDS = ["a", "b", "c", "d"];

function item(id, domain, difficulty, question, options, answer, rationale, figure = null) {
  return {
    id, domain, difficulty, question, figure,
    options: options.map((o, i) => (typeof o === "string" ? { id: OPTION_IDS[i], label: o, figure: null } : { id: OPTION_IDS[i], ...o })),
    answer, rationale,
    review: { status: "pending", reviewers: [] }, // "approved" needs two different reviewers
  };
}

// The whole bank, easier questions first.
export const ITEM_BANK = deepFreeze([
  // ---- Easy ----
  item("QUA-1", "quantitative", "easy",
    "A recipe for 4 people needs 2 cups of rice. How many cups are needed for 10 people?",
    ["4", "5", "6", "8"], "b",
    "2 cups for 4 people is half a cup each. Half of 10 is 5 cups."),
  item("LOG-1", "logical", "easy",
    "Which letter comes next? A, C, E, G, …",
    ["H", "I", "J", "K"], "b",
    "The pattern skips one letter each time. After G, skip H, so the next letter is I."),
  item("VER-1", "verbal", "easy",
    "A notice says: \"In March, the library will stay open until 8 pm on weekdays. On weekends, it will close at its usual time.\" What is changing?",
    ["The closing time every day", "The opening time on weekdays", "The closing time on weekends", "The closing time on weekdays"], "d",
    "The notice gives a new closing time only for weekdays. Weekends stay the same, and opening times are not mentioned."),
  item("SPA-1", "spatial", "easy",
    "You are facing north. You turn right, then right again, then left. Each turn is a quarter turn. Which way are you facing now?",
    ["North", "South", "East", "West"], "c",
    "Right from north is east. Right again is south. Left from south is east."),
  item("SCI-1", "scientific", "easy",
    "You want to find out if light helps a plant grow. You put one plant in sunlight and a similar plant in a dark cupboard. What should you keep the same for both?",
    ["The amount of water they get", "The amount of light they get", "The height they reach at the end", "The colour of your notebook"], "a",
    "Only light should differ. If the water also differs, you cannot tell which one caused the result. Final height is what you measure, and the notebook does not matter."),
  item("PRA-1", "practical", "easy",
    "You put new batteries in a torch, but it does not turn on. What is the most sensible thing to check first?",
    ["If a shop sells better torches", "If the batteries are the right way round", "If it works after a night's rest", "If every part can be taken out"], "b",
    "The batteries were just changed, so check them first. It is quick, free and a common cause."),

  // ---- Medium ----
  item("QUA-2", "quantitative", "medium",
    "A bag costs ₹400. The price is reduced by 25%. What is the new price?",
    ["₹250", "₹275", "₹300", "₹375"], "c",
    "25% of ₹400 is ₹100. ₹400 − ₹100 = ₹300."),
  item("LOG-2", "logical", "medium",
    "Every book on the top shelf is a story book. The book in your hand is not a story book. What must be true?",
    ["It is not from the top shelf", "It is from the top shelf", "It is a science book", "All story books are on the top shelf"], "a",
    "If it were from the top shelf, it would be a story book. It is not, so it cannot be from there. The other statements might be true or false."),
  item("VER-2", "verbal", "medium",
    "\"Many birds fly long distances every year. Some go to find food. Others go to find safer places to raise their young.\" What is the main idea?",
    ["All birds fly long distances", "Birds travel only to find food", "Birds travel far for different reasons", "Young birds cannot fly far"], "c",
    "The text says many birds travel and gives two reasons. It does not say all birds do, or that food is the only reason."),
  item("SPA-2", "spatial", "medium",
    "This shape is turned a quarter turn clockwise (to the right). It is not flipped. Which picture shows the result?",
    [
      { label: "Top row filled, and the middle-right square", figure: ["XXX", "..X", "..."] },
      { label: "Right column filled, and the top-middle square", figure: [".XX", "..X", "..X"] },
      { label: "Bottom row filled, and the middle-right square", figure: ["...", "..X", "XXX"] },
      { label: "Top row filled, and the middle-left square", figure: ["XXX", "X..", "..."] },
    ], "d",
    "Turning clockwise moves the left column to the top row. The bottom-middle square moves to the middle-left.",
    { label: "Left column filled, and the bottom-middle square", rows: ["X..", "X..", "XX."] }),
  item("SCI-2", "scientific", "medium",
    "Paper plane A flew 4 m, 6 m and 5 m. Paper plane B flew 9 m, 2 m and 4 m. Which statement do these results support?",
    ["Plane B always flies farther", "Their average distance is equal, but A is steadier", "Plane A made the longest single flight", "Plane A's average distance is greater"], "b",
    "Both total 15 m over 3 flights, so both average 5 m. Plane A stayed between 4 m and 6 m, while B ranged from 2 m to 9 m. The longest flight, 9 m, was by B."),
  item("PRA-2", "practical", "medium",
    "Three gears are in a row. The first touches the second, and the second touches the third. The first gear turns clockwise. How does the third gear turn?",
    ["Clockwise", "Anticlockwise", "It does not turn", "It keeps changing direction"], "a",
    "Gears that touch turn in opposite directions. The second turns anticlockwise, so the third turns clockwise."),
  item("QUA-3", "quantitative", "medium",
    "Shop A sells 3 soaps for ₹75. Shop B sells 5 of the same soap for ₹120. Which shop charges less for each soap?",
    ["Shop A, by ₹1 each", "Shop A, by ₹5 each", "Both charge the same", "Shop B, by ₹1 each"], "d",
    "Shop A: ₹75 ÷ 3 = ₹25 each. Shop B: ₹120 ÷ 5 = ₹24 each. Shop B charges ₹1 less."),
  item("LOG-3", "logical", "medium",
    "Asha is taller than Bina. Chirag is shorter than Bina. Dev is taller than Asha. Who is the shortest?",
    ["Asha", "Bina", "Chirag", "Dev"], "c",
    "From tallest to shortest, the order is Dev, Asha, Bina, Chirag."),
  item("VER-3", "verbal", "medium",
    "Which words best fill the gap? \"The path was steep and slippery. ____, the group reached the top before sunset.\"",
    ["For this reason", "For example", "In the same way", "Even so"], "d",
    "Reaching the top is surprising on a difficult path, so the words must show contrast. Only \"Even so\" does that."),
  item("SPA-3", "spatial", "medium",
    "You fold a square sheet of paper in half, then in half again. You punch one hole through all the layers, away from the folds. How many holes are there when you open it fully?",
    ["1", "2", "4", "8"], "c",
    "Folding in half twice makes 4 layers. One punch makes one hole in each layer, so there are 4."),
  item("SCI-3", "scientific", "medium",
    "In one town, cold drink sales and the use of fans both go up in the same months. What is the most likely explanation?",
    ["Cold drinks make people use fans", "Using fans makes people buy cold drinks", "One of the numbers must be wrong", "Hot weather increases both"], "d",
    "Two things can rise together because something else causes both. Here, hot weather is the likely cause."),
  item("PRA-3", "practical", "medium",
    "You need to loosen a tight nut. Four spanners fit it and differ only in handle length. You push equally hard at the end of the handle. Which one makes the job easiest?",
    ["The 10 cm handle", "The 15 cm handle", "The 20 cm handle", "The 30 cm handle"], "d",
    "The same push turns the nut more strongly when it is farther from the nut, so the longest handle is easiest."),

  // ---- Hard ----
  item("QUA-4", "quantitative", "hard",
    "A shopkeeper raises a price of ₹200 by 10%. Later, the new price is reduced by 10%. What is the final price?",
    ["₹198", "₹200", "₹202", "₹220"], "a",
    "₹200 + 10% = ₹220. 10% of ₹220 is ₹22. ₹220 − ₹22 = ₹198. The second 10% is taken from a bigger amount."),
  // Corrects the old question bank, which marked 5 as the answer (audit finding F-10).
  item("LOG-4", "logical", "hard",
    "In a code, + means divide, × means subtract, ÷ means multiply, and − means add. Work out 8 + 4 × 3 ÷ 2 − 1. After changing the signs, divide and multiply before you add and subtract.",
    ["−5", "−3", "3", "5"], "b",
    "Changing the signs gives 8 ÷ 4 − 3 × 2 + 1. That is 2 − 6 + 1 = −3."),
  item("VER-4", "verbal", "hard",
    "\"Few customers bought the new soap. However, most of those who did came back to buy it again.\" Which statement does this best support?",
    ["People who tried the soap tended to like it", "Most customers bought the soap", "The soap costs too much", "The shop will stop selling the soap"], "a",
    "Buying again suggests they liked it. The text says few people bought it, and it does not mention the price or the shop's plans."),
  item("SPA-4", "spatial", "hard",
    "A large solid cube is built from 27 small cubes, 3 along each edge. The outside is painted. How many small cubes have no paint on them?",
    ["0", "1", "6", "8"], "b",
    "Only a small cube with no outside face stays unpainted. In a 3 by 3 by 3 cube, that is just the one in the centre."),
  item("SCI-4", "scientific", "hard",
    "Someone claims that a new plant food makes plants grow taller. Which result would count most strongly against the claim?",
    ["Some plants given the food grew tall", "The plant food costs more than others", "Similar plants without the food grew just as tall", "Plants given the food were watered every day"], "c",
    "If similar plants grow just as tall without it, the food made no clear difference. The other results do not test the claim fairly."),
  item("PRA-4", "practical", "hard",
    "You have three jobs. Heating water takes 10 minutes, and you can do other jobs while it heats. Cutting vegetables takes 6 minutes. Washing plates takes 4 minutes. What is the shortest time to finish all three?",
    ["10 minutes", "14 minutes", "16 minutes", "20 minutes"], "a",
    "Start the water first. Cutting and washing take 6 + 4 = 10 minutes, which fits exactly while the water heats."),
]);

// How many questions of each domain the student form has. Four domains get two questions, so a
// result there rests on more than one answer. Spatial and practical get one each: the form has
// room for 10 questions, and these two weigh least in the career areas that use aptitude.
export const FORM_PLAN = Object.freeze({ quantitative: 2, logical: 2, verbal: 2, scientific: 2, spatial: 1, practical: 1 });

// The student form, in the order shown: two easier questions first, then the domains take turns.
export const FORM_IDS = Object.freeze(["QUA-1", "SCI-1", "LOG-2", "VER-2", "SPA-3", "PRA-2", "QUA-3", "LOG-3", "VER-3", "SCI-2"]);
const BY_ID = new Map(ITEM_BANK.map((i) => [i.id, i]));
export const ITEMS = Object.freeze(FORM_IDS.map((id) => BY_ID.get(id)));

/** Returns a list of problems in the bank. An empty list means it is well made, not that it is approved. */
export function validateItems(items = ITEM_BANK) {
  const problems = [];
  const bad = (i, why) => problems.push(`${i.id}: ${why}`);
  const seen = new Set();
  for (const i of items) {
    if (seen.has(i.id)) bad(i, "duplicate ID");
    seen.add(i.id);
    if (!APTITUDES.includes(i.domain)) bad(i, "unknown domain");
    if (!["easy", "medium", "hard"].includes(i.difficulty)) bad(i, "unknown difficulty");
    if (!i.question || !i.rationale) bad(i, "missing text");
    if (i.options.length !== 4) bad(i, "needs 4 options");
    if (new Set(i.options.map((o) => o.id)).size !== i.options.length) bad(i, "duplicate option ID");
    if (new Set(i.options.map((o) => o.label.trim().toLowerCase())).size !== i.options.length) bad(i, "duplicate option text");
    if (i.options.filter((o) => o.id === i.answer).length !== 1) bad(i, "needs exactly one correct option");
    const { status, reviewers } = i.review;
    if (!["pending", "approved"].includes(status)) bad(i, "unknown review status");
    if (status === "approved" && new Set(reviewers).size < 2) bad(i, "approved without two reviewers");
  }
  for (const domain of APTITUDES) {
    const own = items.filter((i) => i.domain === domain).map((i) => i.difficulty).sort().join();
    if (own !== "easy,hard,medium,medium") problems.push(`${domain}: needs 1 easy, 2 medium and 1 hard question`);
  }
  return problems;
}

/** Returns a list of problems in the student form: its size, its balance and its answers. */
export function validateForm(items = ITEMS, plan = FORM_PLAN) {
  const problems = [];
  if (items.length !== 10) problems.push(`the form needs exactly 10 questions, not ${items.length}`);
  if (new Set(items.map((i) => i?.id)).size !== items.length) problems.push("the form repeats a question");
  for (const domain of APTITUDES) {
    const count = items.filter((i) => i?.domain === domain).length;
    if (count < 1) problems.push(`${domain}: not assessed`);
    if (count !== plan[domain]) problems.push(`${domain}: has ${count} questions, the plan says ${plan[domain]}`);
  }
  if (Object.values(plan).reduce((a, b) => a + b, 0) !== items.length) problems.push("the plan does not add up to the form");
  // No answer position should be used much more than another.
  const positions = ["a", "b", "c", "d"].map((id) => items.filter((i) => i?.answer === id).length);
  if (Math.max(...positions) - Math.min(...positions) > 1) problems.push("correct answers are not spread over the four positions");
  return problems;
}

function deepFreeze(value) {
  for (const child of Object.values(value)) if (child && typeof child === "object") deepFreeze(child);
  return Object.freeze(value);
}
