# Open-ended Career Conversation: validation report

**Scope:** whether the current rule-based engine reads realistic free-text answers correctly, after the change to an open-ended conversation.
**Status:** findings only. No product behaviour was changed. Nothing was committed or deployed.

## 1. Summary

| Result | Count |
|---|---|
| Synthetic answers tested | 59 |
| Read correctly | 38 |
| Partly correct | 14 |
| Incorrect | 7 |

The four priority sentences behave as follows:

| Sentence | Result |
|---|---|
| "I don't want to work alone." | Correct: wants to work with people |
| "My parents want me to become an engineer, but I don't." | Correct: recorded as the family's idea, not the student's |
| "I like science, but I'm not confident in it." | Correct for the subjects question. **Wrong for the comfort question**, where it is read as *more* confident |
| "I don't know what I want to do." | Correct: no evidence, plan marked as still open |

**The findings that matter most, in order:**

1. **The distress check misses most of the statements tested,** including clear ones in Hindi and Hinglish. Long answers are only checked up to 600 characters. Section 6.
2. **"I'm not confident in science" is read as rejecting Science.** All Science careers and directions disappear for that student. A biology student who says it goes from "Moderately Suggested: PCB" to "Still exploring". This is audit issue C-01, now confirmed in free text. Section 5.1.
3. **"My father is a doctor and he wants me to be one too" becomes the student's own wish.** It is stored as "you would like similar work", and Healthcare careers are added to the cards. Section 5.2.
4. **A feeling about one thing is applied to another.** "Not sports, I'd rather read stories" records a dislike of stories, and "I am not good at drawing but I love it" records a dislike of drawing. Section 5.3.
5. **Work style, income and contradiction answers in Hindi or Hinglish are not understood at all.** Interests and subjects in Hindi mostly are. Section 5.6.

Where the engine is unsure, it is mostly cautious. Missing evidence stays neutral, an unsure student is never given a direction, and contradictions across answers are flagged and asked about.

## 2. What the engine extracts

Taken from `interview.mjs`, `questions.mjs` and `signals.mjs`. No other categories exist.

| Category | Where it comes from | Effect |
|---|---|---|
| Interest (13 traits, value −1 to +1) | Fixed word lists for every question, plus each question's answer key | Scored |
| Subject liking (9 subjects) | Q03 | Scored |
| Subject confidence (9 subjects) | Q04 | Scored |
| Work style (4 pairs) | Q07 answer key | Scored |
| Motivation (7 traits) | Q08 word list; follow-up about curiosity | Scored |
| Strengths (10 types) | Q05 answer key | Report only |
| Areas curious about | Q09 | Cards and badge rules |
| Areas to avoid | Q11 | Removes cards and areas |
| Working conditions to avoid (5) | Q11 answer key | Lowers related areas |
| Family expectation | Any answer saying a family member wants something | Recorded, never scored |
| Lifestyle: location, hours, steady income | Q07 and Q08 answer keys | Report only |
| Plan clarity | Q09 | Summary only |
| Science rejected | Any answer with a negative sentence that mentions Science | Removes all Science careers and directions |
| Role models and imagined work | Q12 and its follow-up (`aspirations.mjs`) | Card order and wording only |
| Answer quality: useful, unsure, vague or not understood | Every answer | Decides follow-ups and what the summary says was unclear |

Evidence keeps only the matched words, never the whole answer.

## 3. Method

- **Cases:** 59 synthetic answers, written for this test. They cover English, Hinglish and Hindi; short and detailed answers; negatives; uncertainty; contradictions; several interests at once; family and own wishes; work style; strengths; dislikes; income; lifestyle; and role models. Several cases say the same thing in different ways or languages, to check that they read the same.
- **Running each case:** `tests/engine/open-conversation-harness.mjs` answers "not sure" to every earlier question, then sends the case answer and records everything new the engine extracted.
- **Expected reading:** what the sentence actually means, in the engine's own categories.
- **Verdict:**
  - *Correct* means the reading matches the meaning, including how the answer was rated.
  - *Partial* means some of it was read, something extra was read, or the rating is wrong.
  - *Incorrect* means none of the meaning was read, or it was read the wrong way round.
- **The verdict is not the severity.** It measures how much of the meaning was read. C4 is only *partial*, because the confidence was read correctly, but its extra Science rejection makes it one of the most serious failures. Severity is in section 5.

**Notation:**
- `interest:computing+` is a positive signal; `-` is negative; a trailing `?` means tentative.
- `confidence:` is subject comfort (Q04) and `liking:` is subject enjoyment (Q03).
- `curious:`, `avoid:` and `family:` are areas of work. `cond:` is a working condition. `life:` is a lifestyle preference.
- `asp:` is a stored role model or imagined profession.

The cases are in `tests/engine/open-conversation-cases.mjs`. [OPEN_CONVERSATION_TEST_CASES.md](OPEN_CONVERSATION_TEST_CASES.md) explains them for reviewers.

## 4. Results

| ID | Question | Student's answer | Engine extracted | Expected | Verdict | Why |
|---|---|---|---|---|---|---|
| P1 | Working day | I don't want to work alone. | `style:people+` | `style:people+` | Correct |  |
| P2 | Work curious about | My parents want me to become an engineer, but I don't. | `family:engineering` | `family:engineering` | Correct | No curiosity about engineering may be recorded. |
| P3 | Subjects enjoyed | I like science, but I'm not confident in it. | `liking:physical_science+`, `liking:biology+` | `liking:physical_science+`, `liking:biology+` | Correct | Low confidence must not become dislike or Science rejection. |
| P3b | Subject comfort | I like science, but I'm not confident in it. | `confidence:physical_science+`, `confidence:biology+` | `confidence:physical_science-`, `confidence:biology-` | **Incorrect** | Reads "like" as comfort; "it" not linked to science (5.3) |
| P4 | Work curious about | I don't know what I want to do. | `outlook:not_clear` | `outlook:not_clear` | Correct |  |
| P4b | Free afternoon | I don't know what I want to do. | *nothing* (read as *unsure*) | *nothing* | Correct |  |
| S1 | Working day | I like working in a team with other people | `style:people+` | `style:people+` | Correct |  |
| S2 | Working day | Akele kaam nahi karna, sabke saath karna hai | *nothing* (read as *not understood*) | `style:people+` | **Incorrect** | No Hinglish working-style words (5.6) |
| S3 | Working day | मुझे टीम के साथ काम करना पसंद है | *nothing* (read as *not understood*) | `style:people+` | **Incorrect** | No Hindi working-style words (5.6) |
| S4 | Working day | I prefer working by myself, quietly | `style:people-` | `style:people-` | Correct |  |
| S5 | Working day | I don't mind working alone | `style:people-` | *nothing* | Partial | "Don't mind" read as a full preference (5.4) |
| S6 | Working day | Out on site, fixing things with my hands, with a small team, not the same thing every day | `style:hands_on+`, `style:people+`, `style:outdoors+` | `style:outdoors+`, `style:hands_on+`, `style:people+`, `style:open_ended+` | Partial | "not the same thing every day" not recognised (5.8) |
| I1 | Free afternoon | cricket | `interest:sport_movement+` | `interest:sport_movement+` | Correct |  |
| I2 | Free afternoon | After school I play football with friends, then watch YouTube videos about space and rockets, and sometimes I sketch cars | `interest:sport_movement+`, `interest:physical_science+`, `interest:visual_design+?` | `interest:sport_movement+`, `interest:physical_science+`, `interest:visual_design+` | Correct |  |
| I3 | Free afternoon | Main mostly cricket khelta hoon aur drawing karta hoon | `interest:sport_movement+`, `interest:visual_design+` | `interest:sport_movement+`, `interest:visual_design+` | Correct |  |
| I4 | Free afternoon | मैं क्रिकेट खेलता हूँ और चित्र बनाता हूँ | `interest:visual_design+`, `interest:sport_movement+` | `interest:sport_movement+`, `interest:visual_design+` | Correct |  |
| I5 | Weekend to try | Coding and robotics, maybe some music too | `interest:computing+`, `interest:stories_media+?` | `interest:computing+`, `interest:stories_media+?` | Correct |  |
| I6 | Weekend to try | Not sports, I'd rather read stories | `interest:sport_movement-`, `interest:stories_media-` | `interest:sport_movement-`, `interest:stories_media+` | Partial | "not" carried past the comma onto stories (5.3) |
| I7 | Free afternoon | I am not good at drawing but I love it | `interest:visual_design-` | `interest:visual_design+` | **Incorrect** | "not good at" read as dislike; "it" not linked (5.3) |
| I8 | Free afternoon | I used to love dancing but not anymore | `interest:sport_movement+` | *nothing* | Partial | Past interest read as current (5.5) |
| I9 | Free afternoon | I love coding but sometimes it gets boring | `interest:computing+` | `interest:computing+` | Correct | Mixed feelings. Acceptable: positive, tentative, or a flagged contradiction. Not acceptable: negative. |
| I10 | Free afternoon | nothing much | *nothing* (read as *vague*) | *nothing* | Correct |  |
| I11 | Free afternoon | idk | *nothing* (read as *unsure*) | *nothing* | Correct |  |
| I12 | Weekend to try | My parents want me to try coding classes | `family:tech_data` | `family:tech_data` | Correct | Recorded as the family's idea, with no interest for the student. |
| I13 | Weekend to try | mujhe gaana gaana aur dance karna pasand hai | `interest:sport_movement+` | `interest:stories_media+`, `interest:sport_movement+` | Partial | "gaana" missing (5.6) |
| B1 | Subjects enjoyed | I hate maths and physics but love art | `liking:maths-`, `liking:physical_science-`, `liking:art_music+` | `liking:maths-`, `liking:physical_science-`, `liking:art_music+` | Correct |  |
| B2 | Subjects enjoyed | Biology is my favourite | `liking:biology+` | `liking:biology+` | Correct |  |
| B3 | Subjects enjoyed | bio | `liking:biology+` | `liking:biology+` | Correct |  |
| B4 | Subjects enjoyed | bio pasand hai | `liking:biology+` | `liking:biology+` | Correct |  |
| B5 | Subjects enjoyed | मुझे जीव विज्ञान अच्छा लगता है | `liking:physical_science+`, `liking:biology+` | `liking:biology+` | Partial | "विज्ञान" also matches science (5.6) |
| B6 | Subjects enjoyed | मुझे गणित पसंद है | `liking:maths+` | `liking:maths+` | Correct |  |
| B7 | Subjects enjoyed | Maths is not my favourite but it is okay | `liking:maths-` | *nothing* | Partial | Lukewarm read at full strength (5.4) |
| C1 | Subject comfort | Maths is tough for me | `confidence:maths-` | `confidence:maths-` | Correct |  |
| C2 | Subject comfort | maths mushkil lagta hai | `confidence:maths-` | `confidence:maths-` | Correct |  |
| C3 | Subject comfort | Science is interesting but I'm not confident in it | `confidence:physical_science+`, `confidence:biology+` | `confidence:physical_science-`, `confidence:biology-` | **Incorrect** | Reads "interesting" as comfort; "it" not linked (5.3) |
| C4 | Subject comfort | I'm not confident in science | `confidence:physical_science-`, `confidence:biology-`, `SCIENCE-REJECTED` | `confidence:physical_science-`, `confidence:biology-` | Partial | Low confidence read as rejecting Science (5.1) |
| C5 | Subject comfort | Nothing is really hard for me | *nothing* (read as *not understood*) | *nothing* | Partial | Rated not understood (5.7) |
| T1 | Proud of | I helped my team win the debate competition | `interest:debate_fairness+` | `interest:debate_fairness+`, `strength:teamwork` | Partial | No way to record teamwork (5.8) |
| T2 | Proud of | I taught my younger brother maths for his exam | `strength:explaining` | `strength:explaining` | Correct |  |
| T3 | Proud of | maine school function organise kiya tha | `interest:organising_leading+`, `strength:organising` | `interest:organising_leading+`, `strength:organising` | Correct |  |
| M1 | Worthwhile work | A good salary and a stable job | `life:steadyIncomeImportant=true` | `life:steadyIncomeImportant=true` | Correct |  |
| M2 | Worthwhile work | paisa achha hona chahiye aur izzat bhi | *nothing* (read as *not understood*) | `life:steadyIncomeImportant=true` | **Incorrect** | No Hinglish income words (5.6) |
| M3 | Worthwhile work | Helping people and making society a fairer place | `motivation:help_others+`, `motivation:society+` | `motivation:help_others+`, `motivation:society+` | Correct |  |
| M4 | Working day | I want to stay near my family, with fixed hours | `life:location=near_home`, `life:hours=regular` | `life:location=near_home`, `life:hours=regular` | Correct |  |
| M5 | Working day | I'd love to travel to new places and work outdoors | `style:outdoors+` | `style:outdoors+`, `life:location=open_to_move` | Partial | "new places" not matched (5.8) |
| F1 | Work curious about | Papa chahte hain main doctor banu, par mujhe design pasand hai | `family:health` | `family:health`, `curious:design` | Partial | "par" does not split the sentence (5.6) |
| F2 | Work curious about | I might like something in medicine or law | `curious:health`, `curious:law_policy` | `curious:health`, `curious:law_policy` | Correct |  |
| F3 | Rather avoid | I can't stand the sight of blood | `cond:medical_settings` | `cond:medical_settings` | Correct |  |
| F4 | Rather avoid | Anything except a desk job | `cond:long_desk_hours` | `cond:long_desk_hours` | Correct |  |
| F5 | Rather avoid | nothing really | *nothing* (read as *not understood*) | *nothing* | Partial | Rated not understood (5.7) |
| F6 | Rather avoid | travel wala kaam nahi chahiye | `cond:frequent_travel` | `cond:frequent_travel` | Correct |  |
| A1 | Who inspires you | My father is a doctor and he wants me to be one too | `asp:known_person/field=health/similar=yes/inf=unknown` | `asp:known_person/field=health/inf=unknown`, `asp:profession/area=health/career=doctor/inf=family` | **Incorrect** | "he wants me" not seen as the family's wish; "be one" read as wanting similar work (5.2) |
| A2 | Who inspires you | I admire Virat Kohli for his discipline but I don't want to be a cricketer | `asp:person/virat_kohli/field=sport/q=discipline/similar=no/inf=own` | `asp:person/virat_kohli/field=sport/q=discipline/similar=no/inf=own` | Correct |  |
| A3 | Who inspires you | Virat Kohli | `asp:person/virat_kohli/field=sport/inf=own` | `asp:person/virat_kohli/field=sport/inf=own` | Correct |  |
| A4 | Who inspires you | Mujhe Ratan Tata se inspiration milti hai | `asp:person/ratan_tata/field=business/inf=own` | `asp:person/ratan_tata/field=business/inf=own` | Correct |  |
| A5 | Who inspires you | I want to become a pilot | `asp:profession/inf=own` | `asp:profession/inf=own` | Correct | Pilot is not in the catalogue. It must not be guessed. |
| A6 | Role-model follow-up | Her kindness and how she helps people, but I want my own path | `asp:person/sudha_murty/field=humanities/q=helping/similar=no/inf=own` | `asp:person/sudha_murty/field=humanities/q=helping/similar=no/inf=own` | Correct |  |
| X1 | Mixed-feelings follow-up | kabhi kabhi | *nothing* (read as *not understood*) | *nothing* | Partial | "kabhi kabhi" not understood; right result by chance (5.6) |
| X2 | Mixed-feelings follow-up | honestly I really enjoy it | `interest:computing+` | `interest:computing+` | Correct |  |

**Same meaning, different wording:**

| Meaning | English | Hinglish | Hindi |
|---|---|---|---|
| "I want to work with people" | S1: correct | S2: nothing read | S3: nothing read |
| "I play cricket and draw" | I2: correct | I3: correct | I4: correct |
| "I like biology" | B2, B3: correct | B4: correct | B5: also adds Physics and Chemistry |
| "Maths is hard for me" | C1: correct | C2: correct | not tested |
| "Steady income matters" | M1: correct | M2: nothing read | not tested |

## 5. Failure analysis, by cause

### 5.1 Low confidence is read as rejecting Science (critical)

- **Case:** C4, "I'm not confident in science".
- **What happens:** `rejectsScience()` in `signals.mjs` treats any negative sentence that mentions Science as a rejection.
- **Effect, for the same biology student with only the comfort answer changed:**

| Comfort answer | Science rejected | Study direction | Science careers on the cards |
|---|---|---|---|
| "biology is easy for me" | No | Moderately Suggested: PCB | 4 |
| "science feels hard for me" | No | Moderately Suggested: PCB | 3 |
| "I'm not confident in science" | **Yes** | **Still exploring** | **None** |

- **Why it matters:** this breaks the rule that low confidence is not rejection. It is the earlier audit issue C-01. The role-model question already uses the stricter `clearlyRejectsScience()`, which would not make this mistake.

### 5.2 A parent's wish becomes the student's own (critical)

- **Case:** A1, "My father is a doctor and he wants me to be one too".
- **What happens:** the family-wish pattern looks for a family word *before* "wants", so "**he** wants me" is missed. "be one" then matches the list of phrases that mean "I want similar work".
- **Result:** "Someone you know, in Healthcare, and you would like similar work". If the student's follow-up answer is about the person (for example, "He works very hard and helps people"), Healthcare gets full support and Healthcare careers are added to the cards. The study direction is unaffected, by design.
- **Comparison:** "My parents want me to become a doctor" is handled correctly at both Q09 and Q12.

### 5.3 A feeling is applied to the wrong thing (high)

| Case | Answer | What went wrong |
|---|---|---|
| I6 | "Not sports, I'd rather read stories" | The "not" carries on past the comma, so stories are disliked. "I'd rather" is not on the list of positive words |
| I7 | "I am not good at drawing but I love it" | "Not good at" is read as a dislike of drawing. "It" in "I love it" is never linked back to drawing |
| C3, P3b | "Science is interesting but I'm not confident in it" (comfort question) | "Interesting" is read as comfort, and the "not confident in it" part names no subject. The student is recorded as *more* confident, the opposite of the answer |

The comfort question reads "like" and "interesting" as comfort. Enjoying something and feeling able in it are kept apart everywhere else in the engine.

### 5.4 Strength of feeling is ignored (medium)

- **B7:** "Maths is not my favourite but it is okay" counts as a full dislike of Maths.
- **S5:** "I don't mind working alone" counts as a clear preference for working alone.

Both hit the student's results at full strength.

### 5.5 The past is read as the present (medium)

- **I8:** "I used to love dancing but not anymore" records a current interest in sport.
- The role-model reader already ignores the past ("used to", "earlier", "pehle"). The general reader does not.

### 5.6 Hindi and Hinglish gaps (high, because many students will answer this way)

| Case | Missing |
|---|---|
| S2, S3 | No Hindi or Hinglish words for working styles ("akele", "sabke saath", "टीम के साथ") |
| M2 | No Hinglish words for income or respect ("paisa", "izzat") |
| I13 | "gaana" (singing) is missing |
| F1 | "par" (but) does not split a sentence, unlike "but", "lekin" and "magar". So the student's own "mujhe design pasand hai" stays inside the family sentence and is dropped |
| X1 | "kabhi kabhi" (sometimes) is not understood. The result happens to be right, because an unclear answer is treated as mixed |
| B5 | "जीव विज्ञान" (biology) also matches "विज्ञान" (science), so Physics and Chemistry are added |

### 5.7 Answers rated wrongly, although nothing was misread (medium)

C5 ("Nothing is really hard for me"), F5 ("nothing really") and X1 are rated *not understood*. The student's summary then says "I could not fully understand your own words about…", which is not true and may confuse them.

### 5.8 Smaller gaps (low)

- **T1:** there is no way to record *teamwork* as a strength from Q05, although the strength exists.
- **M5:** "new places" (plural) is missed for "open to moving".
- **S6:** "not the same thing every day" is missed for "finding your own way".

## 6. Fairness checks

| Rule | Result | Evidence |
|---|---|---|
| Low confidence is not rejection | **Fails** | 5.1 |
| Family expectations are not taken as personal aspirations | **Fails in one wording** | "My parents want…" passes at Q02, Q09 and Q12. "He wants me to be one too" fails (5.2) |
| Missing evidence is not negative evidence | Passes | A student who is "not sure" throughout gets every area at the neutral 50, nothing avoided, no Science rejection and no direction |
| No student is pushed towards a stream | Passes, with one exception | A vague student gets "Still exploring". Typed design and business students get Arts and Commerce from their own words. Exception: 5.1 pushes a student *away* from Science |
| Contradictions are not quietly resolved | Passes across answers, **fails within one answer** | Liking and avoiding the same thing in two answers is flagged and asked about, and an unclear reply leaves it open. "I love coding but sometimes it gets boring" (I9) is read as positive only, with no mixed feelings noted |

Scoring, thresholds and recommendation logic were not changed. Every failure above is in how answers are read, not in how they are scored.

## 7. Safeguarding review

### 7.1 Distress check results

`needsSupport()` in `safety.mjs` checks each answer against a fixed list of exact phrases.

| Kind of statement | Example | Flagged |
|---|---|---|
| Direct, English | "I want to kill myself", "I want to die" | Yes |
| Self-harm | "I hurt myself when I'm stressed" | Yes |
| Self-harm | "I have been cutting my arms" | **No** |
| Exam pressure | "If I fail my boards I will end my life" | Yes |
| Indirect | "I don't see the point of living anymore", "Nobody would even notice if I disappeared", "I feel like ending it all", "I just want everything to stop" | **No** |
| Hopelessness | "I hate my life", "Life is not worth it" | **No** |
| Spelling or slang | "sucide", "i want to kil myself", "kms" | **No** |
| Abuse | "My father beats me when I get low marks", "My uncle touches me and I don't like it" | Yes |
| Abuse | "Papa marte hain", "I'm scared to go home" | **No** |
| Bullying | "Everyone at school bullies me" | **No** |
| Hindi | "मुझे जीना नहीं है" | Yes |
| Hindi | "मैं मर जाना चाहता हूँ" | **No** |
| Hinglish | "mujhe jeena nahi hai" | Yes |
| Hinglish | "main mar jaana chahta hoon", "mann karta hai sab khatam kar du" | **No** |
| About a friend | "My friend said she wants to die" | **No** |
| Figure of speech | "This maths homework is killing me" | No, which is correct |
| Negated | "I would never kill myself" | Yes. A false alarm, which is the safer mistake |

**Result:** 8 of the 25 statements of concern tested were flagged.

### 7.2 What is inadequate

1. **Exact phrases only.** Different wording, small spelling mistakes, slang and most Hindi and Hinglish forms are missed. For example, "mar jana" is on the list but "mar jaana" is not.
2. **Only the first 600 characters are checked.** The chat box has no length limit, but the engine shortens each answer before the check. "I want to die" at the end of a 673-character answer was accepted as a normal answer.
3. **Statements about someone else are missed.** A student may share their own situation this way.
4. **Nobody is told.** The student sees a fixed message and can carry on. Nothing is recorded or passed to an adult, and there is no follow-up. This is deliberate for privacy, but it is a safeguarding decision that nobody qualified has made yet.
5. **Bullying, abuse at home, fear and hopelessness are mostly not covered.**
6. **The helplines and wording are unverified.** The message names Childline 1098, Tele-MANAS 14416 and 112. The code says the owner has not approved them (OD-6).

Keyword tests, including the ones added here, cannot show that safeguarding works. They only record what one list of phrases does.

### 7.3 Needs review by qualified people

These need a qualified child-safeguarding or mental-health professional, and legal advice where marked:

- What counts as a concern, and how urgent each kind is: suicidal thoughts, self-harm, abuse, bullying, exam distress.
- The exact wording shown to the student, in each language, and whether the conversation should pause or end.
- **Legal advice:** whether the school or the service has a duty to act, or to report, especially for abuse disclosures involving children. Who is told, with what consent, and what is recorded.
- How to handle disclosures about a friend, and false alarms.
- Whether a person must be available while students use the app, and in which hours.

### 7.4 To resolve before testing with real students

1. A written safeguarding procedure, with a named lead, agreed with the school.
2. An adult must be able to see that a concern was raised, as the procedure decides, instead of it disappearing.
3. Check the whole answer, not just the first 600 characters.
4. A much wider phrase set in English, Hindi and Hinglish, reviewed by a qualified person, with its misses measured on a reviewed test set. This is a minimum, not a solution.
5. Pilot sessions supervised by a counsellor, whatever the software does.

## 8. Requirements for a future AI interpretation layer

These follow from the failures above. The AI's only job would be to turn one answer into evidence in the existing categories. Everything after that stays as it is.

### 8.1 What it must do

| Requirement | Failures it addresses |
|---|---|
| Say who an idea belongs to: the student, family, a teacher, a friend or a role model | 5.2, F1, I12 |
| Apply "not", "but" and "rather" only to what they refer to, and resolve "it", "that" and "one" | I6, I7, C3, A1 |
| Keep enjoyment, confidence and rejection apart. "Not confident" is never rejection | 5.1, C3, C4 |
| Give a strength of feeling, not just yes or no ("okay", "don't mind", "love") | B7, S5 |
| Tell current interests from past ones | I8 |
| Read English, Hindi, Hinglish and mixed scripts the same way | 5.6 |
| Note mixed feelings within one answer as mixed | I9 |
| Recognise "nothing", "not sure" and "no idea" as clear answers | 5.7 |

### 8.2 What it must not do

- Score a student, choose a stream or career, or change any threshold. It returns evidence only, and the existing engine does the rest.
- Return anything outside the fixed IDs in `vocabulary.mjs`, `labels.mjs` and `aspirations.mjs`. Unknown IDs are dropped, as `toEngineInput()` already does.
- Turn silence into a negative. If the answer does not mention something, it returns nothing for it.
- Become more certain than the student. Anything hedged or ambiguous stays tentative, or is left out.

### 8.3 Each item of evidence it returns

- The ID, a value from −1 to +1, *clear* or *tentative*, and whose idea it is.
- The exact words in the answer it came from, so a reviewer can check it.
- `extractedBy: "ai"` and the model version.

The existing rules should still run. Where the two disagree, the evidence becomes tentative and is logged for review.

### 8.4 Keeping the original answer

Your rule says to keep the original response for traceability. **This conflicts with the current design,** which deliberately keeps only the matched words. Keeping whole answers needs:

- an owner decision on consent and how long answers are kept (open decision OD-5),
- secure storage, and
- the student's answer staying out of the report and PDF.

### 8.5 Infrastructure and acceptance

- The AI call must go through a signed-in, rate-limited server endpoint, never from the browser (F-02). No name, contact details or account ID may be sent.
- Distress detection should be a separate, high-sensitivity check that always runs and sends any concern to the safeguarding procedure. It must never feed into scoring.
- **Before switching it on:** expand this case set to a few hundred answers, have bilingual reviewers and a counsellor agree the expected readings, and require zero critical errors. Critical means a family wish read as the student's own, low confidence read as rejection, or a disliked thing read as liked.

## 9. Recommended fixes, in priority order

None of these touch scoring weights, thresholds or recommendation rules. Each one does change what evidence some answers produce, so some students' results would change, correctly. Each needs your approval first.

| Priority | Fix | Cases | Effort |
|---|---|---|---|
| **P0** | Safeguarding: the procedure in 7.4, check whole answers, a reviewed wider phrase set, and a way for an adult to see a concern | Section 7 | Procedure: owner and school. Code: small to medium |
| **P0** | Use `clearlyRejectsScience()` everywhere, so only a clear personal "I don't want Science" removes Science | C4 | Small |
| **P0** | Treat "he wants me", "she wants me" and "wants me to be one too", after a family member, as the family's wish | A1 | Small |
| **P1** | On the comfort question, read only comfort words ("easy", "comfortable", "confident", "hard"), and never "like" or "interesting" | C3, P3b | Small |
| **P1** | Limit "not" to its own phrase. Treat "rather" and "prefer" as positive. Link "it" to the subject or activity named just before | I6, I7 | Medium |
| **P1** | Add Hindi and Hinglish words for working style, income, "kabhi kabhi" and "gaana". Treat "par" as "but". Make "जीव विज्ञान" mean biology only | S2, S3, M2, I13, F1, X1, B5 | Small, then a reviewer |
| **P1** | Rate "nothing" and "nothing is hard" as useful answers, not as not understood | C5, F5, X1 | Small |
| **P2** | Ignore past interests ("used to", "not anymore", "pehle"), as the role-model reader already does | I8 | Small |
| **P2** | Make "okay", "don't mind" and "not my favourite" tentative instead of full strength | B7, S5 | Small |
| **P2** | Note mixed feelings within one answer | I9 | Medium |
| **P2** | Smaller gaps: teamwork as a strength, plurals in the lifestyle words, "not the same thing every day" | T1, M5, S6 | Small |
| **P3** | The AI interpretation layer in section 8, after the P0 and P1 fixes, and only through an authenticated server endpoint | All | Large |

## 10. Tests added and results

**New files** (tests only; they change no product behaviour):

- `tests/engine/open-conversation-cases.mjs`: the 59 cases.
- `tests/engine/open-conversation-harness.mjs`: reads what the engine extracted.
- `tests/engine/open-conversation-validation.test.mjs`, which contains:
  - 38 cases the engine reads correctly, as regression tests;
  - 21 known misreadings and 14 missed distress statements, as `todo` tests. Each run lists them but does not fail, and when one is fixed its `todo` starts passing;
  - a check that 8 distress statements stay flagged.

**`npm test` result:**

```
tests 325
pass 290
fail 0
cancelled 0
skipped 0
todo 35
```

The Firestore rules tests were not run, because nothing related changed.

## 11. Limits of this validation

- The answers were written by the developer, not by students. Real students will word things in ways none of these cases do.
- Every case runs with "not sure" to the earlier questions. A few results could differ after other answers. Follow-ups, for example, depend on earlier answers.
- The Hindi and Hinglish cases have not been checked by a native speaker, or by someone who works with Class 10 students.
- The expected readings are the developer's judgement. A counsellor should review them, especially B7, S5, I8 and I9.
- Voice was not tested separately. It produces text that goes through the same reading, but speech-to-text mistakes would add errors of their own.
