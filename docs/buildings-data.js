// ComfyGrade: SJSU buildings and their study spaces, from the team's walk-through notes.
//
// Each building:
//   name       - shown on the page
//   type       - "Academic building", "Campus building", "Library" or "Outdoor seating"
//   amenities  - short tags shown under the name
//   floors     - one entry per study area. Leave it [] if no study spaces have been recorded.
//
// Each floor:
//   name, description, seats, amenities (list of details)
//   studySpace: false  -> the floor is listed but has no open seating (for example labs)

const buildings = {
  "wellness": {
    "name": "Wellness Center",
    "type": "Campus building",
    "amenities": ["Comfortable seating", "Charging outlets"],
    "floors": [
      {
        "name": "Floor 1",
        "description": "Couches & tables",
        "seats": "30+ seats",
        "amenities": ["15 tables", "Couches and swivel chairs", "2 massage chairs", "Good outlet availability"]
      }
    ]
  },

  "engineering": {
    "name": "Charles W. Davidson College of Engineering",
    "type": "Academic building",
    "amenities": ["Air-conditioned", "Mixed seating", "Charging outlets"],
    "floors": [
      {
        "name": "Floor 1",
        "description": "Casual seating",
        "seats": "15–20 chairs",
        "amenities": ["No table seating"]
      },
      {
        "name": "Floor 2",
        "description": "Mixed seating",
        "seats": "13 dual + 5 individual + ~20 chairs",
        "amenities": ["13 dual seating spots", "5 individual seats", "About 20 seats without tables", "Vending machines"]
      },
      {
        "name": "Floor 3",
        "description": "Individual seats & labs",
        "seats": "16 individual seats + 2 labs",
        "amenities": ["16 individual seats, each with an outlet", "ENGR 390 open lab: about 20 seats, each with an outlet", "IEEE D 376A: open to students, 30+ seats"]
      },
      {
        "name": "Floor 4",
        "description": "Individual seating",
        "seats": "10 individual seats",
        "amenities": ["5–8 outlets"]
      }
    ]
  },

  "student-union": {
    "name": "Student Union",
    "type": "Campus building",
    "amenities": ["Usually noisy", "Mixed seating", "Starbucks"],
    "floors": [
      {
        "name": "Lower level",
        "description": "Starbucks & lounge",
        "seats": "About 30 seats at Starbucks",
        "amenities": ["17 tables at Starbucks", "20 couches and chairs with tables"]
      },
      {
        "name": "Floor 1",
        "description": "Group & casual seating",
        "seats": "100+ seats",
        "amenities": ["5 large group tables (8 seats each)", "5–10 individual seats", "Couch seating for 8", "10 tables and chairs with outlets", "Black Leadership and Opportunity Center", "Chicanx Latinx Student Success Center", "Student Involvement"]
      },
      {
        "name": "Upper floor",
        "description": "Tables & couches",
        "seats": "30–40 table seats + 20–25 couches",
        "amenities": ["30–40 seats at tables for two", "20–25 couch seats"]
      }
    ]
  },

  "spartan-complex": {
    "name": "Spartan Complex",
    "type": "Campus building",
    "amenities": ["Usually quiet", "Moderate at peak hours", "Doors open often"],
    "floors": [
      {
        "name": "Floor 1",
        "description": "Individual seating",
        "seats": "15–20 individual seats",
        "amenities": ["No table seating (some mini tables)", "7+ charging ports"]
      },
      {
        "name": "Floor 2",
        "description": "Couches & tables",
        "seats": "~7 couches + 3 tables + ~10 chairs",
        "amenities": ["About 7 couch seats", "3 tables for 2 with swivel chairs", "About 10 hallway chairs without tables", "3–4 charging points", "Nice view"]
      }
    ]
  },

  "dudley-morehead": {
    "name": "Dudley Moorhead Hall",
    "type": "Academic building",
    "amenities": [],
    "floors": []
  },

  "srac": {
    "name": "Spartan Recreation & Aquatic Center (SRAC)",
    "type": "Campus building",
    "amenities": ["Pool view", "Couch seating", "Outdoor deck"],
    "floors": [
      {
        "name": "Floor 1",
        "description": "Small tables",
        "seats": "9 tables for 2",
        "amenities": ["About 2 seats per table"]
      },
      {
        "name": "Floor 2",
        "description": "Tables & couches",
        "seats": "15 table seats + 12 couches",
        "amenities": ["Table seating for 15", "2 group tables for 4", "12 couches", "4 couches with tables (seat 4)", "Pool view"]
      },
      {
        "name": "Outside deck",
        "description": "Outdoor tables",
        "seats": "5 tables (3 chairs each)",
        "amenities": ["3 chairs per table", "Pool view"]
      }
    ]
  },

  "interdisciplinary-science": {
    "name": "Interdisciplinary Science Building",
    "type": "Academic building",
    "amenities": ["Very quiet", "Nice views", "Whiteboards"],
    "floors": [
      {
        "name": "Floor 1",
        "description": "Tables & couches",
        "seats": "About 5 tables",
        "amenities": ["4 couch seats", "Outlets at 1–2 tables"]
      },
      {
        "name": "Floor 2",
        "description": "Pairs & small groups",
        "seats": "5–6 dual seats",
        "amenities": ["2–3 areas for groups of 4–5", "2 connected whiteboards"]
      },
      {
        "name": "Floor 3",
        "description": "Group seating",
        "seats": "3–4 group tables",
        "amenities": ["Group tables for 3–4", "2–3 dual seats", "2 whiteboards", "2–3 charging outlets"]
      },
      {
        "name": "Floor 4",
        "description": "Mixed seating",
        "seats": "About 5 group seats",
        "amenities": ["Group seating for 3–4", "3–4 individual seats (couches, couch + table)", "2 whiteboards", "3–4 outlets"]
      },
      {
        "name": "Floor 5",
        "description": "Group tables & couches",
        "seats": "4–5 group sections",
        "amenities": ["Group tables for 3–4", "3–4 individual couch seats", "3–4 outlets spread out"]
      },
      {
        "name": "Floor 6",
        "description": "Small groups",
        "seats": "2 group + 2–3 pair sections",
        "amenities": ["2 sections for groups of 4", "2–3 sections for pairs", "About 2 individual seats", "3–4 outlets spread out"]
      },
      {
        "name": "Floor 7",
        "description": "Cubbies & couches",
        "seats": "About 10–13 cubby seats",
        "amenities": ["Private cubby seating at tables", "2 group areas with couch/cushion seating for 5–7", "3 whiteboards", "5–7 charging outlets"]
      },
      {
        "name": "Floor 8",
        "description": "CIDS labs only",
        "seats": "No open seating",
        "studySpace": false,
        "amenities": ["CIDS labs"]
      }
    ]
  },

  "library": {
    "name": "Dr. Martin Luther King Jr. Library",
    "type": "Library",
    "amenities": ["Quiet upper floors", "Study rooms", "Open 8 a.m.–8 p.m."],
    "floors": [
      {
        "name": "Lower level",
        "description": "Table & chair seating",
        "seats": "About 100 seats",
        "amenities": [
          "Quiet",
          "Presentation practice room",
          "Microform readers",
          "Mel Chin artwork",
          "Drinking fountain"
        ]
      },
      {
        "name": "Floor 2",
        "description": "Table & chair seating",
        "seats": "About 150 seats",
        "amenities": [
          "Moderate noise",
          "SJSU Writing Center",
          "Public computers",
          "Printer and copier",
          "DiNapoli Gallery"
        ]
      },
      {
        "name": "Floor 3",
        "description": "Table & chair seating",
        "seats": "About 150 seats",
        "amenities": [
          "Moderate noise",
          "Tech Training Center",
          "Recording studio",
          "KLEVR Lab",
          "Printer",
          "Vending machine"
        ]
      },
      {
        "name": "Floor 4",
        "description": "Tables & couches",
        "seats": "About 100 seats",
        "amenities": [
          "Usually lively",
          "Beethoven Center",
          "Listening stations",
          "Music collection",
          "Seed library",
          "Scanner"
        ]
      },
      {
        "name": "Floor 5",
        "description": "Quiet floor",
        "seats": "About 150 seats",
        "amenities": [
          "Quiet",
          "Reservable private study rooms"
        ]
      },
      {
        "name": "Floor 6",
        "description": "Quiet floor",
        "seats": "About 150 seats",
        "amenities": [
          "Quiet",
          "Reservable private study rooms",
          "Quiet study room"
        ]
      },
      {
        "name": "Floor 7",
        "description": "Quiet floor",
        "seats": "About 150 seats",
        "amenities": [
          "Quiet",
          "Reservable private study rooms",
          "Silent study room"
        ]
      },
      {
        "name": "Floor 8",
        "description": "Quiet floor",
        "seats": "About 150 seats",
        "amenities": [
          "Quiet",
          "Reservable private study rooms",
          "Quiet study room"
        ]
      }
    ]
  },

  "sweeny": {
    "name": "Sweeney Hall",
    "type": "Outdoor seating",
    "amenities": ["Outdoor", "Picnic tables"],
    "floors": [
      {
        "name": "Outside",
        "description": "Picnic tables & benches",
        "seats": "10 picnic tables",
        "amenities": ["Benches for 20+ people"]
      }
    ]
  },

  "art": {
    "name": "Art Building",
    "type": "Academic building",
    "amenities": [],
    "floors": []
  },

  "music": {
    "name": "Music Building",
    "type": "Academic building",
    "amenities": [],
    "floors": []
  },

  "bocardo-business": {
    "name": "Boccardo Business Complex",
    "type": "Outdoor seating",
    "amenities": ["Outdoor", "No charging points", "Loud at peak times"],
    "floors": [
      {
        "name": "Outside",
        "description": "Outdoor tables",
        "seats": "About 10 tables",
        "amenities": ["No charging points", "Can be loud at peak class times"]
      }
    ]
  },

  "dwight-bentel": {
    "name": "Dwight Bentel Hall",
    "type": "Academic building",
    "amenities": [],
    "floors": []
  },

  "ccb": {
    "name": "Central Classroom Building",
    "type": "Academic building",
    "amenities": [],
    "floors": []
  },

  "duncan": {
    "name": "Duncan Hall",
    "type": "Outdoor seating",
    "amenities": ["Outdoor", "Tables for 4"],
    "floors": [
      {
        "name": "Outside",
        "description": "Outdoor tables",
        "seats": "5 tables (4 seats each)",
        "amenities": ["4 seats per table"]
      }
    ]
  },

  "clark": {
    "name": "Clark Hall",
    "type": "Academic building",
    "amenities": ["Quiet", "Minimal charging"],
    "floors": [
      {
        "name": "Floor 4",
        "description": "A few seats",
        "seats": "1–5 seats",
        "amenities": ["Minimal charging points", "Quiet", "Air conditioning not confirmed"]
      }
    ]
  }
};

// A building has study spaces if at least one of its floors has open seating
function hasStudySpaces(building) {
  return building.floors.some(floor => floor.studySpace !== false);
}
