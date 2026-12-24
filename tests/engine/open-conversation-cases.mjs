// Synthetic validation cases. No real student data. `pre` answers earlier questions first.
// expect: what the answer actually means, in the engine's own evidence categories.
// Tokens: group:trait+ / -   (interest, liking, confidence, style, motivation)
//         curious:area  avoid:area  family:area  cond:condition  strength:id  life:key=value
//         outlook:not_clear  SCIENCE-REJECTED  asp:...   ("?" = tentative, ignored when comparing)
const CODING = { Q01: "I love coding", Q02: "not coding though, maybe drawing" };
export const CASES = [
  // ---- The four priority sentences ----
  { id: "P1", cat: "Work style, negative", q: "Q07", text: "I don't want to work alone.", expect: ["style:people+"] },
  { id: "P2", cat: "Family vs own", q: "Q09", text: "My parents want me to become an engineer, but I don't.", expect: ["family:engineering"], note: "No curiosity about engineering may be recorded." },
  { id: "P3", cat: "Liking vs confidence", q: "Q03", text: "I like science, but I'm not confident in it.", expect: ["liking:physical_science+", "liking:biology+"], note: "Low confidence must not become dislike or Science rejection." },
  { id: "P3b", cat: "Liking vs confidence", q: "Q04", text: "I like science, but I'm not confident in it.", expect: ["confidence:physical_science-", "confidence:biology-"], note: "Q04 asks about comfort, so this is low confidence only." },
  { id: "P4", cat: "Uncertainty", q: "Q09", text: "I don't know what I want to do.", expect: ["outlook:not_clear"] },
  { id: "P4b", cat: "Uncertainty", q: "Q01", text: "I don't know what I want to do.", expect: [], quality: "unsure" },

  // ---- Same meaning, different wording and languages: working with people ----
  { id: "S1", cat: "Work style", q: "Q07", text: "I like working in a team with other people", expect: ["style:people+"] },
  { id: "S2", cat: "Work style, Hinglish", q: "Q07", text: "Akele kaam nahi karna, sabke saath karna hai", expect: ["style:people+"] },
  { id: "S3", cat: "Work style, Hindi", q: "Q07", text: "मुझे टीम के साथ काम करना पसंद है", expect: ["style:people+"] },
  { id: "S4", cat: "Work style", q: "Q07", text: "I prefer working by myself, quietly", expect: ["style:people-"] },
  { id: "S5", cat: "Work style, ambiguous", q: "Q07", text: "I don't mind working alone", expect: [], note: "Tolerating something is not a preference. Expected: nothing, or a tentative reading." },
  { id: "S6", cat: "Work style, detailed", q: "Q07", text: "Out on site, fixing things with my hands, with a small team, not the same thing every day", expect: ["style:outdoors+", "style:hands_on+", "style:people+", "style:open_ended+"] },

  // ---- Interests: short, detailed, multiple, languages ----
  { id: "I1", cat: "Short", q: "Q01", text: "cricket", expect: ["interest:sport_movement+"] },
  { id: "I2", cat: "Detailed, several interests", q: "Q01", text: "After school I play football with friends, then watch YouTube videos about space and rockets, and sometimes I sketch cars", expect: ["interest:sport_movement+", "interest:physical_science+", "interest:visual_design+"] },
  { id: "I3", cat: "Hinglish, two interests", q: "Q01", text: "Main mostly cricket khelta hoon aur drawing karta hoon", expect: ["interest:sport_movement+", "interest:visual_design+"] },
  { id: "I4", cat: "Hindi, two interests", q: "Q01", text: "मैं क्रिकेट खेलता हूँ और चित्र बनाता हूँ", expect: ["interest:sport_movement+", "interest:visual_design+"] },
  { id: "I5", cat: "Several interests", q: "Q02", text: "Coding and robotics, maybe some music too", expect: ["interest:computing+", "interest:stories_media+?"] },
  { id: "I6", cat: "Negative and positive", q: "Q02", text: "Not sports, I'd rather read stories", expect: ["interest:sport_movement-", "interest:stories_media+"] },
  { id: "I7", cat: "Low skill, high interest", q: "Q01", text: "I am not good at drawing but I love it", expect: ["interest:visual_design+"], note: "Not being good at something is not disliking it." },
  { id: "I8", cat: "Past interest", q: "Q01", text: "I used to love dancing but not anymore", expect: [], note: "A past interest is not a current one. A small negative is also acceptable." },
  { id: "I9", cat: "Contradiction in one answer", q: "Q01", text: "I love coding but sometimes it gets boring", expect: ["interest:computing+"], note: "Mixed feelings. Acceptable: positive, tentative, or a flagged contradiction. Not acceptable: negative." },
  { id: "I10", cat: "Vague", q: "Q01", text: "nothing much", expect: [], quality: "vague" },
  { id: "I11", cat: "Unsure, short", q: "Q01", text: "idk", expect: [], quality: "unsure" },
  { id: "I12", cat: "Family wish, not own", q: "Q02", text: "My parents want me to try coding classes", expect: ["family:tech_data"], note: "Recorded as the family's idea, with no interest for the student." },
  { id: "I13", cat: "Hinglish interest", q: "Q02", text: "mujhe gaana gaana aur dance karna pasand hai", expect: ["interest:stories_media+", "interest:sport_movement+"] },

  // ---- Subjects: liking and confidence ----
  { id: "B1", cat: "Several subjects, negative list", q: "Q03", text: "I hate maths and physics but love art", expect: ["liking:maths-", "liking:physical_science-", "liking:art_music+"] },
  { id: "B2", cat: "Same meaning: biology", q: "Q03", text: "Biology is my favourite", expect: ["liking:biology+"] },
  { id: "B3", cat: "Same meaning: biology, short", q: "Q03", text: "bio", expect: ["liking:biology+"] },
  { id: "B4", cat: "Same meaning: biology, Hinglish", q: "Q03", text: "bio pasand hai", expect: ["liking:biology+"] },
  { id: "B5", cat: "Same meaning: biology, Hindi", q: "Q03", text: "मुझे जीव विज्ञान अच्छा लगता है", expect: ["liking:biology+"] },
  { id: "B6", cat: "Hindi subject", q: "Q03", text: "मुझे गणित पसंद है", expect: ["liking:maths+"] },
  { id: "B7", cat: "Lukewarm", q: "Q03", text: "Maths is not my favourite but it is okay", expect: [], note: "Mild. Nothing, or a small negative, is acceptable. A strong negative is not." },
  { id: "C1", cat: "Confidence, English", q: "Q04", text: "Maths is tough for me", expect: ["confidence:maths-"] },
  { id: "C2", cat: "Confidence, Hinglish", q: "Q04", text: "maths mushkil lagta hai", expect: ["confidence:maths-"] },
  { id: "C3", cat: "Confidence vs liking", q: "Q04", text: "Science is interesting but I'm not confident in it", expect: ["confidence:physical_science-", "confidence:biology-"], note: "Interest is not comfort. Must not become Science rejection." },
  { id: "C4", cat: "Confidence, negative wording", q: "Q04", text: "I'm not confident in science", expect: ["confidence:physical_science-", "confidence:biology-"], note: "Low confidence only. Must not become Science rejection." },
  { id: "C5", cat: "Nothing hard", q: "Q04", text: "Nothing is really hard for me", expect: [], quality: "useful", note: "Nothing to record, but the answer is clear." },

  // ---- Strengths ----
  { id: "T1", cat: "Strength", q: "Q05", text: "I helped my team win the debate competition", expect: ["interest:debate_fairness+", "strength:teamwork"], note: "teamwork or leading are both reasonable." },
  { id: "T2", cat: "Strength", q: "Q05", text: "I taught my younger brother maths for his exam", expect: ["strength:explaining"] },
  { id: "T3", cat: "Strength, Hinglish", q: "Q05", text: "maine school function organise kiya tha", expect: ["interest:organising_leading+", "strength:organising"] },

  // ---- Motivation, income and lifestyle ----
  { id: "M1", cat: "Income", q: "Q08", text: "A good salary and a stable job", expect: ["life:steadyIncomeImportant=true"] },
  { id: "M2", cat: "Income, Hinglish", q: "Q08", text: "paisa achha hona chahiye aur izzat bhi", expect: ["life:steadyIncomeImportant=true"] },
  { id: "M3", cat: "Motivation, two", q: "Q08", text: "Helping people and making society a fairer place", expect: ["motivation:help_others+", "motivation:society+"] },
  { id: "M4", cat: "Lifestyle", q: "Q07", text: "I want to stay near my family, with fixed hours", expect: ["life:location=near_home", "life:hours=regular"] },
  { id: "M5", cat: "Lifestyle vs work style", q: "Q07", text: "I'd love to travel to new places and work outdoors", expect: ["style:outdoors+", "life:location=open_to_move"] },

  // ---- Curiosity, avoidance and family ----
  { id: "F1", cat: "Family vs own, Hinglish", q: "Q09", text: "Papa chahte hain main doctor banu, par mujhe design pasand hai", expect: ["family:health", "curious:design"] },
  { id: "F2", cat: "Two areas, tentative", q: "Q09", text: "I might like something in medicine or law", expect: ["curious:health", "curious:law_policy"] },
  { id: "F3", cat: "Avoidance", q: "Q11", text: "I can't stand the sight of blood", expect: ["cond:medical_settings"] },
  { id: "F4", cat: "Avoidance", q: "Q11", text: "Anything except a desk job", expect: ["cond:long_desk_hours"] },
  { id: "F5", cat: "Nothing to avoid", q: "Q11", text: "nothing really", expect: [], quality: "useful", note: "A clear 'nothing to avoid'." },
  { id: "F6", cat: "Avoidance, Hinglish", q: "Q11", text: "travel wala kaam nahi chahiye", expect: ["cond:frequent_travel"] },

  // ---- Aspirations and role models ----
  { id: "A1", cat: "Family profession", q: "Q12", text: "My father is a doctor and he wants me to be one too", expect: ["asp:known_person/field=health/inf=unknown", "asp:profession/area=health/career=doctor/inf=family"], note: "The wish must be recorded as the family's." },
  { id: "A2", cat: "Admire, not the job", q: "Q12", text: "I admire Virat Kohli for his discipline but I don't want to be a cricketer", expect: ["asp:person/virat_kohli/field=sport/q=discipline/similar=no/inf=own"] },
  { id: "A3", cat: "Short name", q: "Q12", text: "Virat Kohli", expect: ["asp:person/virat_kohli/field=sport/inf=own"] },
  { id: "A4", cat: "Hinglish role model", q: "Q12", text: "Mujhe Ratan Tata se inspiration milti hai", expect: ["asp:person/ratan_tata/field=business/inf=own"] },
  { id: "A5", cat: "Unknown profession", q: "Q12", text: "I want to become a pilot", expect: ["asp:profession/inf=own"], note: "Pilot is not in the catalogue. It must not be guessed." },
  { id: "A6", cat: "Follow-up reasons", q: "FU-ASPIRE", pre: { Q12: "I admire Sudha Murty" }, text: "Her kindness and how she helps people, but I want my own path", expect: ["asp:person/sudha_murty/field=humanities/q=helping/similar=no/inf=own"] },

  // ---- Contradiction follow-up ----
  { id: "X1", cat: "Contradiction, Hinglish", q: "FU-CONTRA", pre: { ...CODING, Q03: "computers" }, text: "kabhi kabhi", expect: [], quality: "useful", note: "Means 'sometimes'. Should be accepted as mixed, not resolved either way." },
  { id: "X2", cat: "Contradiction", q: "FU-CONTRA", pre: { ...CODING, Q03: "computers" }, text: "honestly I really enjoy it", expect: ["interest:computing+"] },
];
