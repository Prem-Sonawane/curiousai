// Made-up students, written as interview answers. Shared by the interview and card tests.

const pick = (selected, text = "") => ({ selected, text });
const type = (text) => ({ text });

export const STUDENTS = {
  design: {
    script: {
      Q01: type("I redraw logos and make edits for my friends"),
      Q02: pick({ try: ["visual_design", "making_fixing", "stories_media"], skip: ["maths_puzzles"] }),
      Q03: pick({ like: ["art_music", "computers"], dislike: ["maths"] }),
      Q04: pick({ comfortable: ["art_music"], effort: ["maths"] }),
      Q05: pick({ pick: ["drew"] }), Q06: pick({ pick: ["redesign"] }),
      Q07: pick({ hands_on: ["a"], open_ended: ["a"], people: ["depends"] }),
      Q08: pick({ pick: ["create", "independence"] }), Q09: pick({ area: ["design"], sure: ["ideas"] }),
      "Q10-CRE": pick({ pick: ["look"] }), Q11: pick({ area: ["finance"] }),
    },
    top: "design", probe: "Q10-CRE", streams: ["ARTS"],
  },
  pcm: {
    script: {
      Q01: type("I make small games in Scratch and solve puzzles"),
      Q02: pick({ try: ["computing", "maths_puzzles", "making_fixing"] }),
      Q03: pick({ like: ["maths", "computers", "physical_science"] }),
      Q04: pick({ comfortable: ["maths", "computers"] }),
      Q05: pick({ pick: ["app", "puzzle"] }), Q06: pick({ pick: ["online"] }),
      Q07: pick({ people: ["b"], open_ended: ["a"] }), Q08: pick({ pick: ["make_things_work", "understand"] }),
      Q09: pick({ area: ["tech_data"] }), "Q10-SCI": pick({ pick: ["software"] }), Q11: pick({ area: ["nothing"] }),
    },
    top: "tech_data", probe: "Q10-SCI", streams: ["PCM"],
  },
  health: {
    script: {
      Q01: type("Watching videos about animals and how bodies heal"),
      Q02: pick({ try: ["health_care", "living_world", "people_society"] }),
      Q03: pick({ like: ["biology"] }), Q04: pick({ comfortable: ["biology"], effort: ["maths"] }),
      Q05: pick({ pick: ["nature", "unwell"] }), Q06: pick({ pick: ["healthy"] }),
      Q07: pick({ people: ["a"], hands_on: ["a"] }), Q08: pick({ pick: ["help_others", "understand"] }),
      Q09: pick({ area: ["health"] }), "Q10-SCI": pick({ pick: ["bodies"] }), Q11: type("no"),
    },
    top: "health", probe: "Q10-SCI", streams: ["PCB"],
  },
  business: {
    script: {
      Q01: pick({ pick: ["plan"] }), Q02: pick({ try: ["money_trade", "organising_leading"] }),
      Q03: pick({ like: ["economics_money", "languages"] }), Q04: pick({ comfortable: ["economics_money"] }),
      Q05: pick({ pick: ["sold", "event"] }), Q06: pick({ pick: ["team"] }),
      Q07: pick({ people: ["a"], open_ended: ["a"] }), Q08: pick({ pick: ["independence", "challenge"] }),
      Q09: pick({ area: ["business"] }), "Q10-COM": pick({ pick: ["grow"] }), Q11: pick({ area: ["nothing"] }),
    },
    top: "business", probe: "Q10-COM", streams: ["COMMERCE"],
  },
  sport: {
    script: {
      Q01: type("cricket and running"), Q02: pick({ try: ["sport_movement", "health_care"] }),
      Q03: pick({ like: ["physical_education"] }), Q04: pick({ comfortable: ["physical_education"] }),
      Q05: pick({ pick: ["trained"] }), Q06: pick({ pick: ["games"] }), Q07: pick({ hands_on: ["a"], outdoors: ["a"] }),
      Q08: pick({ pick: ["challenge", "help_others"] }), Q09: pick({ area: ["sport"] }), "Q10-WIDE": pick({ pick: ["athlete"] }),
      Q11: pick({ area: ["nothing"] }),
    },
    top: "sport", probe: "Q10-WIDE", streams: [],
  },
};
