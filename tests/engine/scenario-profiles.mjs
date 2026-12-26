// Ten realistic students, answering in their own words (Phase 2 validation brief, Phase 5).
// Used by tests/engine/scenarios.test.mjs and scripts/scenarios.mjs. Synthetic answers only.
const t = (text) => ({ text });

export const PROFILES = {
  engineeringNoMaths: {
    about: "Wants engineering but dislikes Mathematics",
    picks: ["mechanical_robotics_engineer", "civil_engineer", "architect", "software_engineer", "entrepreneur"],
    script: {
      Q01: t("I build things with old motors and fix bicycles"), Q02: t("Build a robot or repair something"), Q03: t("I like physics and computers, maths is not for me"),
      Q04: t("Physics is comfortable, maths takes a lot of effort"), Q05: t("I fixed our water pump at home"), Q06: t("Rebuild the stall so it looks better"),
      Q12: t("I want to become an engineer"), Q07: t("Working in a workshop with my hands, building machines with a small team"), Q08: t("Solving practical problems"),
      "DS-GOAL": t("I would design and build machines and fix them when they break"), Q09: t("Engineering, I am quite sure"),
      Q13: t("PCM because I want to be an engineer"), Q14: t("I like physics and computer science, I hate maths"), "DS-SUBJECT": t("It is the subject itself, I just do not enjoy maths"),
      Q11: t("Nothing really"),
    },
  },
  medicineUnsureBiology: {
    about: "Wants medicine but is uncertain about Biology",
    picks: ["doctor", "nurse", "pharmacist", "biotechnologist", "psychologist"],
    script: {
      Q01: t("I watch videos about the human body and help my grandmother with her medicines"), Q02: t("Learn first aid"), Q03: t("I enjoy chemistry and English, biology is okay I guess"),
      Q04: t("Chemistry is comfortable, I am not confident in biology"), Q05: t("I helped a friend who was injured at school"), Q06: t("Offer a first-aid corner"),
      Q12: t("I want to become a doctor"), Q07: t("In a hospital, helping patients, with nurses around"), Q08: t("Helping people"),
      "DS-GOAL": t("I would examine patients and help them get better"), Q09: t("Medicine, but I am not sure about biology"),
      Q13: t("Maybe PCB, but I am not sure if I am good enough at biology"), "DS-STREAM-WHY": t("Because I want to be a doctor"),
      Q14: t("Chemistry is fine, biology is hard because of all the memorising"), Q11: t("Not travelling a lot"),
    },
  },
  entrepreneurTech: {
    about: "Interested in entrepreneurship and technology",
    picks: ["entrepreneur", "software_engineer", "marketing_manager", "data_scientist", "designer"],
    script: {
      Q01: t("I code small apps and sell stickers online"), Q02: t("Make an app and run a small stall"), Q03: t("I like computers, maths and economics"),
      Q04: t("Computers and maths are comfortable"), Q05: t("I built a website for my uncle's shop and it got more customers"), Q06: t("Set up an online order page"),
      Q12: t("I want to start my own tech company"), Q07: t("Running my own startup in an office, leading a small team, building apps"), Q08: t("Making my own decisions and taking on challenges"),
      Q09: t("Business and technology"), Q13: t("Confused between PCM and commerce"), "DS-STREAM-WHY": t("I like coding but I also like business"),
      Q14: t("I like maths, computer science and economics, business studies sounds interesting"), Q11: t("Nothing"),
    },
  },
  parentsScienceLovesArts: {
    about: "Parents want Science, student prefers Arts",
    picks: ["journalist", "psychologist", "lawyer", "designer", "civil_servant"],
    script: {
      Q01: t("I write stories and read about history"), Q02: t("Write a story or debate something"), Q03: t("I love history, English and political science. Science is not for me"),
      Q04: t("History and English are comfortable, physics takes effort"), Q05: t("I won a debate competition"), Q06: t("Make a fun announcement"),
      Q12: t("My parents want me to be a doctor but I want to be a journalist"), Q07: t("Talking to people, writing, travelling to report stories"), Q08: t("Making society fairer"),
      Q09: t("Journalism and law"), Q13: t("Mummy papa chahte hain ki main science loon, par mujhe arts lena hai"),
      Q14: t("I would enjoy history, political science and psychology"), Q11: t("Hospitals and blood"),
    },
  },
  mathsEconomics: {
    about: "Likes Mathematics and Economics",
    picks: ["financial_analyst", "chartered_accountant", "data_scientist", "banking_professional", "entrepreneur"],
    script: {
      Q01: t("Solving puzzles and reading about money and the stock market"), Q02: t("Solve number puzzles and track money for a stall"), Q03: t("I love maths and economics"),
      Q04: t("Maths and economics are comfortable"), Q05: t("I managed the money for our class trip"), Q06: t("Check prices and offer a deal"),
      Q12: t("No one in particular"), Q07: t("In an office analysing numbers, mostly on my own"), Q08: t("Understanding how things work and a steady income"),
      Q09: t("Finance, a few ideas"), Q13: t("Not decided yet"), Q14: t("Maths, economics and accountancy sound good"), Q11: t("Nothing"),
    },
  },
  designUnsure: {
    about: "Wants design but is unsure about the stream",
    picks: ["designer", "architect", "marketing_manager", "software_engineer", "journalist"],
    script: {
      Q01: t("I draw and design posters"), Q02: t("Design an outfit or a room"), Q03: t("I enjoy art and computers"),
      Q04: t("Art is comfortable"), Q05: t("I designed the posters for our school fest"), Q06: t("Redesign the posters and display"),
      Q12: t("I want to be a designer"), Q07: t("In a studio, designing, in my own way"), Q08: t("Creating something new"),
      Q09: t("Design"), Q13: t("I don't know which stream is right for design"), Q14: t("Fine arts sounds fun, computer science too, not sure about the rest"), Q11: t("Nothing"),
    },
  },
  noGoal: {
    about: "No specific career goal",
    picks: ["teacher" in {} ? "" : "psychologist", "nurse", "banking_professional", "civil_servant", "journalist"],
    script: {
      Q01: t("Mostly on my phone or with friends"), Q02: t("Maybe something with friends"), Q03: t("English is okay"),
      Q12: t("No one"), Q09: t("No idea yet"), Q13: t("Pata nahi, abhi decide nahi kiya"), Q14: t("Not sure"),
    },
  },
  allShelves: {
    about: "Selects careers from all four shelves",
    picks: ["software_engineer", "doctor", "chartered_accountant", "lawyer", "designer"],
    script: {
      Q01: t("Coding and reading"), Q02: t("Make a website and debate"), Q03: t("I like computers and English"),
      Q05: t("I coded a quiz game"), Q07: t("At a laptop, on my own, solving problems"), Q08: t("Understanding how things work"),
      Q09: t("Technology and law"), Q13: t("Not sure, maybe PCM"), Q14: t("Computer science and maths"), Q11: t("Nothing"),
    },
  },
  contradictory: {
    about: "Contradictory interests",
    picks: ["doctor", "designer", "entrepreneur", "civil_engineer", "journalist"],
    script: {
      Q01: t("I love drawing"), Q02: t("Draw something. Actually I hate drawing, it is boring"), Q03: t("I like biology. I also hate biology sometimes"),
      Q05: t("I helped someone who was unwell"), Q07: t("With people, but also alone"), Q08: t("Helping people and creating something new"),
      Q09: t("Doctor or designer"), "FU-CONTRA": t("kabhi kabhi"), Q13: t("PCB or arts"), Q14: t("Biology and fine arts"), Q11: t("Nothing"),
    },
  },
  changesPreference: {
    about: "Changes stream preference during the conversation",
    picks: ["chartered_accountant", "entrepreneur", "financial_analyst", "software_engineer", "marketing_manager"],
    script: {
      Q01: t("Planning events and earning pocket money"), Q02: t("Run a small stall and track the money"), Q03: t("I like maths and economics"),
      Q04: t("Maths is comfortable"), Q05: t("I sold handmade cards and earned money"), Q06: t("Check prices and offer a deal"),
      Q12: t("I want to become a CA"), Q07: t("In an office, with clients, organising their accounts"), Q08: t("Taking on challenges"),
      Q09: t("Accounting, quite clear"), Q13: t("I want PCM because everyone says it has more scope"),
      "DS-STREAM-WHY": t("Everyone says it has more scope"),
      // Q11 is the one question after Q13 in the journey order, so the change of mind comes there.
      Q11: t("Nothing really. Actually I want commerce now, accountancy and economics sound right for me"),
    },
  },
};

// Engaged, but with thin evidence: a little about drawing, people and making things.
export const THIN = {
  Q01: t("Sometimes I draw, sometimes I help my mother in her shop"), Q02: t("Maybe design something or sell something"),
  Q03: t("Art and English are okay"), Q05: t("I made a poster for a school event"), Q07: t("With a few people, doing something creative"),
  Q08: t("Creating something new"), Q09: t("Maybe design or business, a few ideas"),
  // The journey steps (journey.mjs), answered as briefly as the rest.
  "JX-FIELDS": { journey: { fields: ["design", "marketing"], lenses: { design: "creative" } } },
  "JX-SCENARIO": t("I would make posters and videos that get everyone talking"),
};
