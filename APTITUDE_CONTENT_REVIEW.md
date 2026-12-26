# Career Reasoning Activity: content review

For the two people reviewing the questions, and the product owner.

> **Do not use these questions with real students yet.** Two qualified people must validate all 24 items first. They were drafted with AI help. Automated checks have been run, but **no teacher or assessment specialist has reviewed them.**

## Who should review

- **Reviewer 1:** a Class 10 teacher of Maths or Science.
- **Reviewer 2:** someone with experience in assessment or school counselling, who did not help write the items.

## How to review

1. **Answer first.** Work through the questions **before** looking at the answers below. Run the activity locally (see `DEVELOPMENT.md`) and note your answers.
2. Compare your answers with this sheet. Any difference means the item must be fixed or removed.
3. Check each item against this list:
   - There is one clearly correct answer, and every other option is clearly wrong.
   - A typical Class 10 student can understand the wording, including one who studies in another language.
   - It tests reasoning, not memory, coaching or syllabus knowledge.
   - It is fair across gender, region, religion, income, and city or village life.
   - The explanation is correct and easy to follow.
   - The difficulty label seems right.
4. Work separately, then discuss any disagreement.
5. Try the approved set with at least 30 students. Look again at any question that fewer than 20% or more than 90% answer correctly.

**To record approval,** sign the table at the end. A developer then sets that item's `review` in `public/engine/aptitude-items.mjs` to `approved` with both reviewers' initials. A test rejects approval with fewer than two.

## Points needing extra attention

- **LOG-4** replaces the old question with the wrong answer key. The correct answer is **−3**, not 5. Check whether the rule about order of operations is clear enough.
- **VER-1 to VER-4** depend on reading English. A student may find them hard because of language, not reasoning.
- **SPA-2** uses pictures. Check it on a phone and with a screen reader.
- **SPA-4** and **QUA-4** are well-known puzzle types, so coached students may have seen them.
- One or two questions in a domain give only a rough signal. Check that nobody plans to use the results for selection or ranking.

## The 10-question student form (proposed, not validated)

Students now answer 10 questions, not 24. The other 14 stay in the bank below, so they can be reviewed and used in a later form. Please review all 24, and the 10 first.

The student form (form-2-draft) uses these 10: QUA-1, SCI-1, LOG-2, VER-2, SPA-3, PRA-2, QUA-3, LOG-3, VER-3, SCI-2.

| Domain | Questions | Items |
|---|---|---|
| Working with numbers (quantitative) | 2 | QUA-1 (easy), QUA-3 (medium) |
| Patterns and logic (logical) | 2 | LOG-2, LOG-3 (medium) |
| Understanding text (verbal) | 2 | VER-2, VER-3 (medium) |
| Testing ideas and reading results (scientific) | 2 | SCI-1 (easy), SCI-2 (medium) |
| Shapes and space (spatial) | 1 | SPA-3 (medium) |
| How things work (practical) | 1 | PRA-2 (medium) |

**Why this split.** Every domain is assessed. Four domains get two questions, so their result rests on more than one answer. Spatial and practical get one each, because the form has room for 10 and these two carry the least weight in the career areas that use aptitude. The hard items were left out: with so few questions, items that most students can attempt tell us more. SPA-2 (a picture question) was left out so the form works the same on every screen and screen reader. The correct answers are spread over the four positions (a: 3, b: 2, c: 3, d: 2).

**How it is scored** (`public/engine/profile.mjs` and `public/engine/aptitude.mjs`):

- Each domain is scored on its own. There is no total score.
- A domain is read only when all of its questions were answered. A skipped question is never counted as wrong, and a domain with a skip says nothing.
- The share of correct answers gives the first form's value (a quarter or less −0.5, half 0, three quarters 0.5, all 1). This is then scaled by the number of questions out of the first form's 4, because fewer questions are weaker evidence:
  - 2 questions: 0 right −0.25, 1 right 0, 2 right 0.5.
  - 1 question: wrong −0.125, right 0.25.
- Aptitude is 10% of a career area's fit, as before, and the stream recommendation still depends mainly on the conversation. With the new values, aptitude can move a career area's fit by at most +2.5 or −1.25 points (it was +5 or −2.5).
- Results show as "comfortable", "mixed" or "not shown here", with confidence "indicative". They are never called "strong", because one or two answers cannot show that.
- Results saved from the first form (4 questions a domain) keep their old values.

**Limits.** This form has not been tried with students. Two questions, or one, cannot measure a domain reliably: a single slip changes the result. Before using it, try it with at least 30 students, check how often each item is answered correctly, and compare the results with the 24-question form for the same students.

## Items

### Quantitative reasoning (shown as "Working with numbers")

**QUA-1** · easy · review: pending

A recipe for 4 people needs 2 cups of rice. How many cups are needed for 10 people?

- a) 4
- b) 5
- c) 6
- d) 8

Answer: **b) 5**. 2 cups for 4 people is half a cup each. Half of 10 is 5 cups.

**QUA-2** · medium · review: pending

A bag costs ₹400. The price is reduced by 25%. What is the new price?

- a) ₹250
- b) ₹275
- c) ₹300
- d) ₹375

Answer: **c) ₹300**. 25% of ₹400 is ₹100. ₹400 − ₹100 = ₹300.

**QUA-3** · medium · review: pending

Shop A sells 3 soaps for ₹75. Shop B sells 5 of the same soap for ₹120. Which shop charges less for each soap?

- a) Shop A, by ₹1 each
- b) Shop A, by ₹5 each
- c) Both charge the same
- d) Shop B, by ₹1 each

Answer: **d) Shop B, by ₹1 each**. Shop A: ₹75 ÷ 3 = ₹25 each. Shop B: ₹120 ÷ 5 = ₹24 each. Shop B charges ₹1 less.

**QUA-4** · hard · review: pending

A shopkeeper raises a price of ₹200 by 10%. Later, the new price is reduced by 10%. What is the final price?

- a) ₹198
- b) ₹200
- c) ₹202
- d) ₹220

Answer: **a) ₹198**. ₹200 + 10% = ₹220. 10% of ₹220 is ₹22. ₹220 − ₹22 = ₹198. The second 10% is taken from a bigger amount.

### Logical and pattern reasoning (shown as "Patterns and logic")

**LOG-1** · easy · review: pending

Which letter comes next? A, C, E, G, …

- a) H
- b) I
- c) J
- d) K

Answer: **b) I**. The pattern skips one letter each time. After G, skip H, so the next letter is I.

**LOG-2** · medium · review: pending

Every book on the top shelf is a story book. The book in your hand is not a story book. What must be true?

- a) It is not from the top shelf
- b) It is from the top shelf
- c) It is a science book
- d) All story books are on the top shelf

Answer: **a) It is not from the top shelf**. If it were from the top shelf, it would be a story book. It is not, so it cannot be from there. The other statements might be true or false.

**LOG-3** · medium · review: pending

Asha is taller than Bina. Chirag is shorter than Bina. Dev is taller than Asha. Who is the shortest?

- a) Asha
- b) Bina
- c) Chirag
- d) Dev

Answer: **c) Chirag**. From tallest to shortest, the order is Dev, Asha, Bina, Chirag.

**LOG-4** · hard · review: pending

In a code, + means divide, × means subtract, ÷ means multiply, and − means add. Work out 8 + 4 × 3 ÷ 2 − 1. After changing the signs, divide and multiply before you add and subtract.

- a) −5
- b) −3
- c) 3
- d) 5

Answer: **b) −3**. Changing the signs gives 8 ÷ 4 − 3 × 2 + 1. That is 2 − 6 + 1 = −3.

### Verbal reasoning (shown as "Understanding text")

**VER-1** · easy · review: pending

A notice says: "In March, the library will stay open until 8 pm on weekdays. On weekends, it will close at its usual time." What is changing?

- a) The closing time every day
- b) The opening time on weekdays
- c) The closing time on weekends
- d) The closing time on weekdays

Answer: **d) The closing time on weekdays**. The notice gives a new closing time only for weekdays. Weekends stay the same, and opening times are not mentioned.

**VER-2** · medium · review: pending

"Many birds fly long distances every year. Some go to find food. Others go to find safer places to raise their young." What is the main idea?

- a) All birds fly long distances
- b) Birds travel only to find food
- c) Birds travel far for different reasons
- d) Young birds cannot fly far

Answer: **c) Birds travel far for different reasons**. The text says many birds travel and gives two reasons. It does not say all birds do, or that food is the only reason.

**VER-3** · medium · review: pending

Which words best fill the gap? "The path was steep and slippery. ____, the group reached the top before sunset."

- a) For this reason
- b) For example
- c) In the same way
- d) Even so

Answer: **d) Even so**. Reaching the top is surprising on a difficult path, so the words must show contrast. Only "Even so" does that.

**VER-4** · hard · review: pending

"Few customers bought the new soap. However, most of those who did came back to buy it again." Which statement does this best support?

- a) People who tried the soap tended to like it
- b) Most customers bought the soap
- c) The soap costs too much
- d) The shop will stop selling the soap

Answer: **a) People who tried the soap tended to like it**. Buying again suggests they liked it. The text says few people bought it, and it does not mention the price or the shop's plans.

### Visual and spatial reasoning (shown as "Shapes and space")

**SPA-1** · easy · review: pending

You are facing north. You turn right, then right again, then left. Each turn is a quarter turn. Which way are you facing now?

- a) North
- b) South
- c) East
- d) West

Answer: **c) East**. Right from north is east. Right again is south. Left from south is east.

**SPA-2** · medium · review: pending

This shape is turned a quarter turn clockwise (to the right). It is not flipped. Which picture shows the result?

Shape: ■□□ / ■□□ / ■■□ (Left column filled, and the bottom-middle square)

- a) Top row filled, and the middle-right square: ■■■ / □□■ / □□□
- b) Right column filled, and the top-middle square: □■■ / □□■ / □□■
- c) Bottom row filled, and the middle-right square: □□□ / □□■ / ■■■
- d) Top row filled, and the middle-left square: ■■■ / ■□□ / □□□

Answer: **d) Top row filled, and the middle-left square**. Turning clockwise moves the left column to the top row. The bottom-middle square moves to the middle-left.

**SPA-3** · medium · review: pending

You fold a square sheet of paper in half, then in half again. You punch one hole through all the layers, away from the folds. How many holes are there when you open it fully?

- a) 1
- b) 2
- c) 4
- d) 8

Answer: **c) 4**. Folding in half twice makes 4 layers. One punch makes one hole in each layer, so there are 4.

**SPA-4** · hard · review: pending

A large solid cube is built from 27 small cubes, 3 along each edge. The outside is painted. How many small cubes have no paint on them?

- a) 0
- b) 1
- c) 6
- d) 8

Answer: **b) 1**. Only a small cube with no outside face stays unpainted. In a 3 by 3 by 3 cube, that is just the one in the centre.

### Scientific and analytical reasoning (shown as "Testing ideas and reading results")

**SCI-1** · easy · review: pending

You want to find out if light helps a plant grow. You put one plant in sunlight and a similar plant in a dark cupboard. What should you keep the same for both?

- a) The amount of water they get
- b) The amount of light they get
- c) The height they reach at the end
- d) The colour of your notebook

Answer: **a) The amount of water they get**. Only light should differ. If the water also differs, you cannot tell which one caused the result. Final height is what you measure, and the notebook does not matter.

**SCI-2** · medium · review: pending

Paper plane A flew 4 m, 6 m and 5 m. Paper plane B flew 9 m, 2 m and 4 m. Which statement do these results support?

- a) Plane B always flies farther
- b) Their average distance is equal, but A is steadier
- c) Plane A made the longest single flight
- d) Plane A's average distance is greater

Answer: **b) Their average distance is equal, but A is steadier**. Both total 15 m over 3 flights, so both average 5 m. Plane A stayed between 4 m and 6 m, while B ranged from 2 m to 9 m. The longest flight, 9 m, was by B.

**SCI-3** · medium · review: pending

In one town, cold drink sales and the use of fans both go up in the same months. What is the most likely explanation?

- a) Cold drinks make people use fans
- b) Using fans makes people buy cold drinks
- c) One of the numbers must be wrong
- d) Hot weather increases both

Answer: **d) Hot weather increases both**. Two things can rise together because something else causes both. Here, hot weather is the likely cause.

**SCI-4** · hard · review: pending

Someone claims that a new plant food makes plants grow taller. Which result would count most strongly against the claim?

- a) Some plants given the food grew tall
- b) The plant food costs more than others
- c) Similar plants without the food grew just as tall
- d) Plants given the food were watered every day

Answer: **c) Similar plants without the food grew just as tall**. If similar plants grow just as tall without it, the food made no clear difference. The other results do not test the claim fairly.

### Practical and technical reasoning (shown as "How things work")

**PRA-1** · easy · review: pending

You put new batteries in a torch, but it does not turn on. What is the most sensible thing to check first?

- a) If a shop sells better torches
- b) If the batteries are the right way round
- c) If it works after a night's rest
- d) If every part can be taken out

Answer: **b) If the batteries are the right way round**. The batteries were just changed, so check them first. It is quick, free and a common cause.

**PRA-2** · medium · review: pending

Three gears are in a row. The first touches the second, and the second touches the third. The first gear turns clockwise. How does the third gear turn?

- a) Clockwise
- b) Anticlockwise
- c) It does not turn
- d) It keeps changing direction

Answer: **a) Clockwise**. Gears that touch turn in opposite directions. The second turns anticlockwise, so the third turns clockwise.

**PRA-3** · medium · review: pending

You need to loosen a tight nut. Four spanners fit it and differ only in handle length. You push equally hard at the end of the handle. Which one makes the job easiest?

- a) The 10 cm handle
- b) The 15 cm handle
- c) The 20 cm handle
- d) The 30 cm handle

Answer: **d) The 30 cm handle**. The same push turns the nut more strongly when it is farther from the nut, so the longest handle is easiest.

**PRA-4** · hard · review: pending

You have three jobs. Heating water takes 10 minutes, and you can do other jobs while it heats. Cutting vegetables takes 6 minutes. Washing plates takes 4 minutes. What is the shortest time to finish all three?

- a) 10 minutes
- b) 14 minutes
- c) 16 minutes
- d) 20 minutes

Answer: **a) 10 minutes**. Start the water first. Cutting and washing take 6 + 4 = 10 minutes, which fits exactly while the water heats.

## Sign-off

| Item | Reviewer 1 (initials, date) | Reviewer 2 (initials, date) | Changes needed |
|---|---|---|---|
| QUA-1 | | | |
| QUA-2 | | | |
| QUA-3 | | | |
| QUA-4 | | | |
| LOG-1 | | | |
| LOG-2 | | | |
| LOG-3 | | | |
| LOG-4 | | | |
| VER-1 | | | |
| VER-2 | | | |
| VER-3 | | | |
| VER-4 | | | |
| SPA-1 | | | |
| SPA-2 | | | |
| SPA-3 | | | |
| SPA-4 | | | |
| SCI-1 | | | |
| SCI-2 | | | |
| SCI-3 | | | |
| SCI-4 | | | |
| PRA-1 | | | |
| PRA-2 | | | |
| PRA-3 | | | |
| PRA-4 | | | |
