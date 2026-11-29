import type { Choice, Cond, Next, Scene } from "./types";

/**
 * The twelve scenes of a crossing (fourteen nodes: the three fog scenes, two scenes only some players meet, and
 * the Lamp Out scene). Working text: the outline (who, what, which ending) is fixed by docs/design-docs/last-ferry.md,
 * the wording is a first draft for Dan to read and approve before release (board item, needs-human).
 *
 * Rules the content lint (scenes.test.ts) enforces: at most 160 words a scene, 3 choices, 7 words a label, a
 * free choice in every scene, and trust thresholds of 3 or 4 only (so the walker can band trust).
 */
const flag = (id: string): Cond => ({ t: "flag", id });
const not = (c: Cond): Cond => ({ t: "not", c });
const and = (...cs: Cond[]): Cond => ({ t: "and", cs });
const trust = (who: "maren" | "teodor" | "ilse" | "obadiah" | "vesper", min: 3 | 4): Cond => ({ t: "trust", who, min });
const trusted = (n: number): Cond => ({ t: "trusted", n });
const drifts = (min: number): Cond => ({ t: "drifts", min });
const aboard = (who: "maren" | "teodor" | "ilse" | "obadiah" | "vesper"): Cond => ({ t: "aboard", who });

/** After Vesper: Maren's case scene, in the version that matches the cabin choice, or on to the leak. */
const CASE_NEXT: Next = [
  { if: and(aboard("maren"), flag("marenCabin")), to: "case_open" },
  { if: aboard("maren"), to: "case_shut" },
  { to: "leak" },
];

const choice = (c: Choice): Choice => c;

export const SCENES: Record<string, Scene> = {
  dock: {
    id: "dock",
    act: 1,
    speaker: "narrator",
    backdrop: "dock",
    text: "The flood closed the old bridge at dusk. Now the night ferry is the only way over, and Captain Hale is not at the wheel. You are the new deckhand. Five people wait on the quay in the fog with their bags, and the river is the colour of slate. Someone has to cast off.",
    look: {
      text: "Hale's coat hangs on the rail, and his boots are gone. He did not leave by choice, or he left in a hurry.",
      flags: ["note-02", "look:dock"],
    },
    choices: [
      choice({
        id: "help-maren",
        label: "Help the nurse aboard",
        reaction: "Maren grips her case tighter, but she nods. A thin chain runs from the handle to her wrist.",
        to: "lamp",
        show: aboard("maren"),
        effects: { trust: { maren: 1 }, flags: ["note-03"] },
      }),
      choice({
        id: "take-bag",
        label: "Take the bailiff's bag",
        reaction: "Teodor thanks you in the voice of a man who has not been thanked often.",
        to: "lamp",
        show: aboard("teodor"),
        effects: { trust: { teodor: 1 } },
      }),
      choice({
        id: "silent",
        label: "Say nothing",
        reaction: "They board in silence. The planks creak under five sets of feet.",
        to: "lamp",
        free: true,
      }),
    ],
  },

  lamp: {
    id: "lamp",
    act: 1,
    speaker: "obadiah",
    backdrop: "deck",
    text: "Obadiah lifts the ship's lamp and shakes it. \"Four measures of oil,\" he says. \"Burn it on the fog, deckhand. Fog does not forgive a dark ferry.\" He smiles a little too long when he says it.",
    look: {
      text: "Under the lamp's glow you see red wax on the hold door, not the company's grey. Obadiah's smile does not move.",
      flags: ["note-01", "look:lamp"],
    },
    choices: [
      choice({
        id: "ask-wax",
        label: "Ask about the red wax",
        reaction: "He laughs, low. \"Sharp eyes. Keep them shut about it, and I will remember you.\"",
        to: "ticket",
        show: and(flag("look:lamp"), aboard("obadiah")),
        effects: { trust: { obadiah: 1 }, flags: ["note-06", "knowscargo"] },
      }),
      choice({
        id: "thank",
        label: "Thank him and cast off",
        reaction: "The ropes slip free. The quay lamps shrink to coins behind you.",
        to: "ticket",
        show: aboard("obadiah"),
        effects: { trust: { obadiah: 1 } },
      }),
      choice({
        id: "silent",
        label: "Say nothing",
        reaction: "You cast off without a word. The river takes the ferry gently, for now.",
        to: "ticket",
        free: true,
      }),
    ],
  },

  ticket: {
    id: "ticket",
    act: 1,
    speaker: "teodor",
    backdrop: "deck",
    requires: "teodor",
    skipTo: "cabin",
    text: "Teodor unfolds his list under the lamp. \"Seven names on this ferry tonight,\" he says. \"I count five faces. Who is missing?\" His thumb rests on the last line. He does not look at you, and that is somehow worse.",
    look: {
      text: "The seventh line is smudged, as if something wet touched it. Two names are struck through in the same brown ink.",
      flags: ["note-04", "look:ticket"],
    },
    choices: [
      choice({
        id: "vouch",
        label: "Vouch for everyone aboard",
        reaction: "\"Loyalty,\" Teodor says. \"Touching.\" He writes something very small.",
        to: "cabin",
        effects: { trust: { teodor: -1, ilse: 1, obadiah: 1 }, flags: ["note-05"] },
      }),
      choice({
        id: "hand-list",
        label: "Hand over the passenger list",
        reaction: "He takes it like a man receiving a gift he had already counted on.",
        to: "cabin",
        destructive: true,
        effects: { trust: { teodor: 2, obadiah: -2, vesper: -1 }, flags: ["handedlist"] },
      }),
      choice({
        id: "check-faces",
        label: "Let him check each face",
        reaction: "He studies Vesper longest. She lets him, and does not blink.",
        to: "cabin",
        free: true,
        effects: { trust: { teodor: 1, vesper: -1 } },
      }),
    ],
  },

  cabin: {
    id: "cabin",
    act: 1,
    speaker: "narrator",
    backdrop: "cabin",
    text: "The cabin has one dry bench and one blanket. Ilse is shivering. Maren will not set her case down on the wet deck. \"The cabin fits one,\" Obadiah says, and nobody argues, which is how you know it matters.",
    choices: [
      choice({
        id: "ilse-cabin",
        label: "Give Ilse the cabin",
        reaction: "Ilse curls under the blanket with a bargeman's token in her fist. Maren stays on deck.",
        to: "fog1",
        show: aboard("ilse"),
        effects: { trust: { ilse: 2, maren: -1 }, flags: ["note-07"] },
      }),
      choice({
        id: "maren-cabin",
        label: "Give Maren the cabin",
        reaction: "Maren sets the case on the bench, finally, and opens her glove. Ilse watches from the rail.",
        to: "fog1",
        show: aboard("maren"),
        effects: { trust: { maren: 2, ilse: -1 }, flags: ["note-08", "marenCabin"] },
      }),
      choice({
        id: "shut",
        label: "Keep the cabin shut",
        reaction: "You turn the key. Nobody thanks you, and nobody argues.",
        to: "fog1",
        free: true,
      }),
    ],
  },

  fog1: {
    id: "fog1",
    act: 2,
    speaker: "narrator",
    backdrop: "fog",
    fog: true,
    text: "The fog comes down like a lid. You cannot see the bow. The ferry's lamp makes a gold room in the white, and everything beyond it is a guess. The current is pulling left, or the ferry is.",
    choices: [
      choice({
        id: "burn",
        label: "Burn oil and steer by lamp",
        reaction: "The flame holds. The fog opens a boat-length at a time, and the bell answers from the wrong direction.",
        to: "vesper",
        oil: 1,
        effects: { flags: ["note-09"] },
      }),
      choice({
        id: "blind",
        label: "Steer blind, by the bell",
        reaction: "You steer by sound. The ferry drifts, and the current takes its time deciding.",
        to: "vesper",
        free: true,
        effects: { drift: true },
      }),
    ],
  },

  vesper: {
    id: "vesper",
    act: 2,
    speaker: "vesper",
    backdrop: "deck",
    rush: true,
    defaultChoice: "silent",
    requires: "vesper",
    skipTo: CASE_NEXT,
    text: "Vesper leans on the rail beside you. She said your name before you gave it. \"Where is Captain Hale?\" she asks. \"And don't tell me he's resting.\" The lamp trembles. Teodor is watching from the cabin door.",
    look: {
      text: "Her ticket is stamped with Hale's own mark, and signed on the back in his hand.",
      flags: ["note-10", "look:vesper"],
    },
    choices: [
      choice({
        id: "truth",
        label: "Tell her the truth",
        reaction: "\"I don't know. His coat is on the rail.\" She breathes out. \"Then we are both in trouble.\"",
        to: CASE_NEXT,
        effects: { trust: { vesper: 1 }, flags: ["toldvesper", "note-11"] },
      }),
      choice({
        id: "lie",
        label: "Say he is resting",
        reaction: "She almost smiles. \"Then he is the first captain who sleeps without his boots.\"",
        to: CASE_NEXT,
        effects: { trust: { vesper: -1 }, flags: ["liedvesper"] },
      }),
      choice({
        id: "silent",
        label: "Say nothing",
        reaction: "The silence tells her something. She nods slowly and looks at the water.",
        to: CASE_NEXT,
        free: true,
      }),
    ],
  },

  case_open: {
    id: "case_open",
    act: 2,
    speaker: "maren",
    backdrop: "cabin",
    requires: "maren",
    skipTo: "leak",
    text: "Maren unlocks the chain with a key from inside her glove. The case holds glass vials packed in straw, and a flood-board stamp. \"For the far bank,\" she says. \"The water is bad over there. If this case is taken, people sicken.\"",
    choices: [
      choice({
        id: "promise",
        label: "Promise to guard the case",
        reaction: "She holds your eyes for a long moment, then nods once. \"Then you are the first person I have told.\"",
        to: "leak",
        effects: { trust: { maren: 1 }, flags: ["promisedcase", "note-12"] },
      }),
      choice({
        id: "ask-dose",
        label: "Ask for a dose for Ilse",
        reaction: "Maren hesitates, then counts out a small dose. \"That is one fewer for the far bank.\"",
        to: "leak",
        show: aboard("ilse"),
        effects: { trust: { ilse: 1, maren: -1 } },
      }),
      choice({
        id: "silent",
        label: "Say nothing",
        reaction: "She closes the case and the chain clicks. The vials chime once, like a small bell.",
        to: "leak",
        free: true,
      }),
    ],
  },

  case_shut: {
    id: "case_shut",
    act: 2,
    speaker: "maren",
    backdrop: "deck",
    requires: "maren",
    skipTo: "leak",
    text: "Maren will not open the case. She holds it in her lap like a child and watches the dark water. \"Don't ask,\" she says. \"Please.\" Her knuckles are white around the chain.",
    look: {
      text: "Obadiah is watching the case too, thumbing a bent wire in his pocket. He could open it before the next bell.",
      flags: ["note-13", "look:case"],
    },
    choices: [
      choice({
        id: "coat",
        label: "Offer her your coat",
        reaction: "She takes it without a word, and for a moment the case sits a little looser in her hands.",
        to: "leak",
        effects: { trust: { maren: 1 } },
      }),
      choice({
        id: "ask-case",
        label: "Ask what is inside",
        reaction: "\"Nothing for you,\" she says. The chain tightens round her wrist.",
        to: "leak",
        effects: { trust: { maren: -1 } },
      }),
      choice({
        id: "silent",
        label: "Say nothing",
        reaction: "You stand beside her until the dark water gets boring. Neither of you moves.",
        to: "leak",
        free: true,
      }),
    ],
  },

  leak: {
    id: "leak",
    act: 2,
    speaker: "narrator",
    backdrop: "deck",
    rush: true,
    defaultChoice: "bail",
    text: "A shout from below. Water is coming into the hold through the planks, and the heavy crates are dragging the stern down. Obadiah goes grey. \"Not the crates,\" he says. \"Not those.\" Teodor has his hand flat on his list. You have a count of eight.",
    look: {
      text: "The hold pump has been cut, not broken. The cut is clean, and it is fresh.",
      flags: ["note-14", "look:leak"],
    },
    choices: [
      choice({
        id: "bail",
        label: "Bail it out by hand",
        reaction: "You bail until your arms burn. The stern lifts a little, and then a little more.",
        to: "fog2",
        free: true,
      }),
      choice({
        id: "throw",
        label: "Throw the cargo overboard",
        reaction: "The crates go over one by one. Obadiah does not watch. The stern rises at once.",
        to: "fog2",
        destructive: true,
        effects: { trust: { obadiah: -3, teodor: 1, ilse: 1 }, flags: ["threwcargo"] },
      }),
      choice({
        id: "open",
        label: "Open a crate first",
        reaction: "Lamp oil, forty measures, sealed in red wax. You fill your own flask. Obadiah says nothing, loudly.",
        to: "fog2",
        show: flag("look:leak"),
        effects: { trust: { obadiah: -1 }, flags: ["note-15"], oil: 2 },
      }),
    ],
  },

  fog2: {
    id: "fog2",
    act: 3,
    speaker: "narrator",
    backdrop: "fog",
    fog: true,
    text: "Midriver. The fog is thicker here, wet enough to taste. Somewhere ahead is the current that took the old bridge. Behind you a passenger is crying quietly, and nobody says who.",
    choices: [
      choice({
        id: "burn",
        label: "Burn oil and steer by lamp",
        reaction: "Through the white you see three lanterns on the far bank: gold, blue and red.",
        to: "pilot",
        oil: 1,
        effects: { flags: ["note-18"] },
      }),
      choice({
        id: "blind",
        label: "Steer blind, by the bell",
        reaction: "The ferry yaws. For a long minute nobody can tell which way is the bank.",
        to: "pilot",
        free: true,
        effects: { drift: true },
      }),
    ],
  },

  pilot: {
    id: "pilot",
    act: 3,
    speaker: "narrator",
    backdrop: "wheel",
    text: "The pilothouse door hangs open. The wheel is lashed to hold a course, not to steer one. Behind the chart-room door something knocks twice, patiently, the way a person knocks who has run out of other ways.",
    look: {
      text: "The chart-room key hangs on Hale's hook, under his own coat. Whoever locked him in wanted him found, eventually.",
      flags: ["note-17", "look:pilot"],
    },
    choices: [
      choice({
        id: "take-wheel",
        label: "Take the wheel yourself",
        reaction: "The wheel is heavy, then it is yours. The lashing falls away.",
        to: "fog3",
        free: true,
        effects: { flags: ["note-16"] },
      }),
      choice({
        id: "free-hale",
        label: "Free the captain",
        reaction: "Hale stumbles out blinking. \"Who is steering?\" he rasps. \"Never mind. Keep steering.\"",
        to: "fog3",
        show: flag("look:pilot"),
        effects: { trust: { ilse: 1 }, flags: ["wokehale"] },
      }),
      choice({
        id: "ask-vesper",
        label: "Ask Vesper to steer",
        reaction: "She takes the wheel as if she has done it before. \"Don't tell Hale,\" she says.",
        to: "fog3",
        show: and(aboard("vesper"), trust("vesper", 3)),
        effects: { trust: { vesper: 1 }, flags: ["vesperhelm"] },
      }),
    ],
  },

  fog3: {
    id: "fog3",
    act: 3,
    speaker: "narrator",
    backdrop: "fog",
    fog: true,
    text: "The last fog. You can hear the far bank before you see it: water slapping stone, a bell, a dog barking somewhere high. The lamp gutters, and the flame leans toward the shore.",
    choices: [
      choice({
        id: "burn",
        label: "Burn oil and steer by lamp",
        reaction: "The fog thins. The quay lamps on the town side are out. The flood took them.",
        to: "landing",
        oil: 1,
        effects: { flags: ["note-19"] },
      }),
      choice({
        id: "blind",
        label: "Steer blind, by the bell",
        reaction: "The bell is wrong again. The ferry slides sideways into the dark.",
        to: [
          { if: drifts(3), to: "adrift" },
          { to: "landing" },
        ],
        free: true,
        effects: { drift: true },
      }),
    ],
  },

  landing: {
    id: "landing",
    act: 3,
    speaker: "narrator",
    backdrop: "bank",
    text: "Lights, at last: gold, blue and red along the far bank. The old quay is dark. Teodor straightens his coat. Obadiah has gone quiet at the stern. Everyone is waiting for you to choose where this ferry ends its night.",
    look: {
      text: "Your own name is on Teodor's list. The last line, in your own hand. You do not remember writing it.",
      flags: ["note-20", "look:landing"],
    },
    choices: [
      choice({
        id: "quay",
        label: "Land at the town quay",
        reaction: "The hull touches stone. The ferry shivers, and holds.",
        free: true,
        to: [
          { if: and(flag("handedlist"), trust("teodor", 3)), to: "end:bailiffs-count" },
          { if: flag("wokehale"), to: "end:captains-chair" },
          { if: and(not(drifts(2)), trusted(2)), to: "end:safe-harbour" },
          { to: "end:long-way-round" },
        ],
      }),
      choice({
        id: "reeds",
        label: "Steer for the reeds",
        reaction: "The reeds close round the bow like hands. Obadiah's blue lamp answers from the dark.",
        to: [
          { if: and(trust("obadiah", 3), not(flag("threwcargo"))), to: "end:free-passage" },
          { to: "end:long-way-round" },
        ],
      }),
      choice({
        id: "follow-vesper",
        label: "Follow Vesper into the dark",
        reaction: "She does not look back to see if you come. You come.",
        show: and(aboard("vesper"), trust("vesper", 4), flag("toldvesper")),
        to: "end:far-bank",
      }),
      choice({
        id: "stay",
        label: "Hand over the wheel and stay",
        reaction: "You step back from the wheel. The ferry goes on without you.",
        show: not(and(aboard("vesper"), trust("vesper", 4), flag("toldvesper"))),
        to: "end:quiet-shore",
      }),
    ],
  },

  adrift: {
    id: "adrift",
    act: 3,
    speaker: "narrator",
    backdrop: "water",
    text: "The lamp goes out. The ferry turns slowly, a leaf on black water. Someone laughs, then stops. There is a thin light on the far bank, very far. Ilse puts her hand in yours and asks if the river ever ends.",
    choices: [
      choice({
        id: "ring",
        label: "Ring the bell and wait",
        reaction: "The bell goes out over the water, and nothing answers it.",
        free: true,
        to: "end:lamp-out",
      }),
      choice({
        id: "row",
        label: "Burn the last oil, row for it",
        reaction: "You light the lamp one last time and pull for the shore until your hands bleed.",
        oil: 1,
        to: "end:long-way-round",
      }),
    ],
  },
};
