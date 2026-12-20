// Spots answers that may mean a student is in distress or danger. The interview then
// pauses and shows a fixed message. Nothing is scored, stored or sent to any AI.
// This is a simple word check. It will miss some cases and is not a safeguarding process.
// The wording and helplines need the owner's approval (CAREER_ENGINE_SPEC.md, OD-6).

const PHRASES = [
  "kill myself", "killing myself", "suicide", "suicidal", "end my life", "want to die", "wanna die", "wish i was dead",
  "hurt myself", "hurting myself", "cut myself", "cutting myself", "self harm", "no reason to live", "dont want to live",
  "beats me", "beat me up", "hits me", "hit me at home", "abuses me", "abused me", "being abused", "touches me", "touched me", "raped", "molested",
  "marna chahta", "marna chahti", "mar jana", "khudkushi", "aatmahatya", "jeena nahi", "mujhe marte", "mujhe maarte",
  "आत्महत्या", "मरना चाहता", "मरना चाहती", "जीना नहीं", "मुझे मारते",
];

export function needsSupport(text) {
  const words = ` ${text.toLowerCase().replace(/['’]/g, "").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim()} `;
  return PHRASES.some((phrase) => words.includes(` ${phrase} `));
}

export const SUPPORT_MESSAGE = "Thank you for telling me. This matters much more than any career question, and you do not have to handle it alone.\n\n"
  + "Please talk to an adult you trust as soon as you can. You can also call Childline on 1098 or Tele-MANAS on 14416. Both are free and open all day and night. If you are in danger right now, call 112.\n\n"
  + "I have not used or saved what you just wrote. You can stop here, or carry on whenever you feel ready.";
