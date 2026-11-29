import type { Choice, Cond, Next, PassengerId, Scene } from "./types";

/**
 * The scene nodes of a crossing. A crossing is 12 slots long; most slots have several nodes that compete for them
 * (storylets), and the routing lists below pick one from the state, so two crossings with different choices read
 * different scenes. Working text: the outline (who, what, which ending) is fixed by docs/design-docs/last-ferry.md,
 * the wording is a first draft for Dan to read and approve before release (board item, needs-human).
 *
 * The 12 slots, and the nodes that can fill each (first match wins, in the order of the routing lists):
 *   1 dock            2 lamp, lamp_alt            3 ilse_token, ticket_friend, ticket, bench (when nobody is left to meet)
 *   4 cabin, bench    5 fog1                      6 vesper_wary, vesper, rail_alone
 *   7 teodor_hunt, obadiah_deal, ilse_cold, case_open, ilse_game, case_shut, night_watch
 *   8 leak, leak_plain                            9 fog2_lost, fog2
 *  10 shoal, pilot   11 fog3_lost, fog3_dim, fog3
 *  12 landing_hale, landing_bailiff, landing (or adrift, after three drifts)
 *
 * Rules the content lint (story.test.ts) enforces: at most 160 words a scene, 3 choices shown at once, 7 words a
 * label, a free choice in every scene, and trust thresholds of 3 or 4 only (so the walker can band trust).
 */
const flag = (id: string): Cond => ({ t: "flag", id });
const not = (c: Cond): Cond => ({ t: "not", c });
const and = (...cs: Cond[]): Cond => ({ t: "and", cs });
const trust = (who: PassengerId, min: 3 | 4): Cond => ({ t: "trust", who, min });
const drifts = (min: number): Cond => ({ t: "drifts", min });
const oil = (min: number): Cond => ({ t: "oil", min });
const aboard = (who: PassengerId): Cond => ({ t: "aboard", who });

/** Slot 4: the cabin needs both Maren and Ilse to mean anything; otherwise the brazier on the bench. */
const CABIN_NEXT: Next = [{ if: and(aboard("maren"), aboard("ilse")), to: "cabin" }, { to: "bench" }];

/** Slot 3: who the deckhand meets next, decided by who was helped at the dock and who is aboard. */
const SLOT3: Next = [
  { if: and(aboard("ilse"), trust("maren", 3)), to: "ilse_token" },
  { if: and(aboard("teodor"), trust("teodor", 3)), to: "ticket_friend" },
  { if: aboard("teodor"), to: "ticket" },
  { if: aboard("ilse"), to: "ilse_token" },
  { to: "bench" },
];

/** Slot 6: Vesper's question, colder when the list went to Teodor. Vesper's scenes skip to `rail_alone` without her. */
const SLOT6: Next = [{ if: flag("handedlist"), to: "vesper_wary" }, { to: "vesper" }];

/** Slot 7: what the earlier choices have set in motion. Each branch is reachable in a normal five-passenger crossing except `night_watch`. */
const SLOT7: Next = [
  { if: and(flag("handedlist"), aboard("teodor")), to: "teodor_hunt" },
  { if: and(flag("knowscargo"), aboard("obadiah")), to: "obadiah_deal" },
  { if: and(flag("marenCabin"), aboard("ilse"), not(trust("ilse", 3))), to: "ilse_cold" },
  { if: flag("marenCabin"), to: "case_open" },
  { if: and(aboard("ilse"), trust("ilse", 3)), to: "ilse_game" },
  { if: aboard("maren"), to: "case_shut" },
  { to: "night_watch" },
];

/** Slot 9: a ferry that has already drifted does not know where it is. */
const FOG2_NEXT: Next = [{ if: drifts(1), to: "fog2_lost" }, { to: "fog2" }];

/** Slot 10: two drifts put the ferry on the shoal instead of in front of the pilothouse. */
const SLOT10: Next = [{ if: drifts(2), to: "shoal" }, { to: "pilot" }];

/** Slot 11: the last fog depends on how the ferry got here and how much lamp is left. */
const SLOT11: Next = [{ if: drifts(2), to: "fog3_lost" }, { if: not(oil(2)), to: "fog3_dim" }, { to: "fog3" }];

/** Slot 12: the last decision, set up by Hale (if freed) or Teodor (if trusted with the list). */
const LANDING: Next = [
  { if: flag("wokehale"), to: "landing_hale" },
  { if: and(flag("handedlist"), trust("teodor", 3)), to: "landing_bailiff" },
  { to: "landing" },
];

/** After the last steering choice: a third drift is the Lamp Out scene, otherwise the landing. */
const LAST_BLIND: Next = [{ if: drifts(3), to: "adrift" }, ...LANDING];

/** The Vesper ending: she trusts you fully and you told her the truth. */
const FOLLOWS_VESPER: Cond = and(aboard("vesper"), trust("vesper", 4), flag("toldvesper"));

const choice = (c: Choice): Choice => c;

export const SCENES: Record<string, Scene> = {
  // ---- Act 1 -----------------------------------------------------------------------------------------------

  dock: {
    id: "dock",
    act: 1,
    speaker: "narrator",
    backdrop: "dock",
    text: "The flood closed the old bridge at dusk. Now the night ferry is the only way over, and Captain Hale is not at the wheel. You are the new deckhand. The passengers wait on the quay in the fog with their bags, and the river is the colour of slate. Someone has to cast off.",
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
        reaction: "They board in silence. The planks creak under their feet.",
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
    requires: "obadiah",
    skipTo: "lamp_alt",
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
        to: SLOT3,
        show: and(flag("look:lamp"), aboard("obadiah")),
        effects: { trust: { obadiah: 1 }, flags: ["note-06", "knowscargo"] },
      }),
      choice({
        id: "thank",
        label: "Thank him and cast off",
        reaction: "The ropes slip free. The quay lamps shrink to coins behind you.",
        to: SLOT3,
        show: aboard("obadiah"),
        effects: { trust: { obadiah: 1 } },
      }),
      choice({
        id: "silent",
        label: "Say nothing",
        reaction: "You cast off without a word. The river takes the ferry gently, for now.",
        to: SLOT3,
        free: true,
      }),
    ],
  },

  lamp_alt: {
    id: "lamp_alt",
    act: 1,
    speaker: "narrator",
    backdrop: "deck",
    text: "The ship's lamp hangs on a hook by the wheel, its glass smoked brown. There are four measures of oil in it by the scratches on the reservoir. Nobody else seems to have thought about it. Whatever the fog does tonight, this is what you will have to answer it with, one measure at a time.",
    look: {
      text: "Under the lamp's glow you see red wax on the hold door, not the company's grey. Somebody sealed it in a hurry.",
      flags: ["note-01", "look:lamp"],
    },
    choices: [
      choice({
        id: "check-hold",
        label: "Check the red-waxed hold door",
        reaction: "The seal is fresh, and it is not the company's. You press it back the way you found it.",
        to: SLOT3,
        show: flag("look:lamp"),
        effects: { flags: ["knowscargo"] },
      }),
      choice({
        id: "trim",
        label: "Trim the wick and cast off",
        reaction: "The flame steadies, small and yellow. The ropes slip free, and the quay lamps shrink to coins behind you.",
        to: SLOT3,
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
    skipTo: CABIN_NEXT,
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
        to: CABIN_NEXT,
        effects: { trust: { teodor: -1, ilse: 1, obadiah: 1 }, flags: ["note-05"] },
      }),
      choice({
        id: "hand-list",
        label: "Hand over the passenger list",
        reaction: "He takes it like a man receiving a gift he had already counted on.",
        to: CABIN_NEXT,
        destructive: true,
        effects: { trust: { teodor: 2, obadiah: -2, vesper: -1 }, flags: ["handedlist"] },
      }),
      choice({
        id: "check-faces",
        label: "Let him check each face",
        reaction: "He studies Vesper longest. She lets him, and does not blink.",
        to: CABIN_NEXT,
        free: true,
        effects: { trust: { teodor: 1, vesper: -1 } },
      }),
    ],
  },

  ticket_friend: {
    id: "ticket_friend",
    act: 1,
    speaker: "teodor",
    backdrop: "deck",
    requires: "teodor",
    skipTo: CABIN_NEXT,
    text: "Teodor has not stopped being grateful about the bag, which makes him almost likeable. He lowers his voice and unfolds his list. \"Seven names tonight,\" he says. \"I count five faces. Hale should have been the sixth. Do you know who the seventh is?\" He is asking, not accusing, and that makes it harder to lie to him.",
    look: {
      text: "Two names are struck through in brown ink, and the seventh line is smudged, as if something wet touched it.",
      flags: ["note-04", "look:ticket"],
    },
    choices: [
      choice({
        id: "share",
        label: "Tell him what you saw",
        reaction: "You describe the coat on the rail and the missing boots. He writes it down in a small hand, and thanks you, and means it.",
        to: CABIN_NEXT,
        effects: { trust: { teodor: 1, vesper: -1 } },
      }),
      choice({
        id: "hand-list",
        label: "Hand over the passenger list",
        reaction: "He takes it as a man receives a gift he had already counted on. \"This will be remembered,\" he says. It does not sound like a threat.",
        to: CABIN_NEXT,
        destructive: true,
        effects: { trust: { teodor: 2, obadiah: -2, vesper: -1 }, flags: ["handedlist"] },
      }),
      choice({
        id: "unsure",
        label: "Say you do not know",
        reaction: "\"No,\" he says. \"I did not think you did.\" He folds the list away and keeps the pencil out.",
        to: CABIN_NEXT,
        free: true,
      }),
    ],
  },

  ilse_token: {
    id: "ilse_token",
    act: 1,
    speaker: "ilse",
    backdrop: "deck",
    requires: "ilse",
    skipTo: CABIN_NEXT,
    text: "A small hand tugs your sleeve. Ilse holds up a brass token on a string, the kind bargemen use to mark a place in the queue. \"A man gave me this,\" she says. \"He told me to give it to whoever steers. He had no boots on.\" She watches your face to see whether that was the right thing to say.",
    look: {
      text: "The token is stamped with the ferry company's anchor, and on the back, scratched with a nail: HALE.",
      flags: ["note-07", "look:token"],
    },
    choices: [
      choice({
        id: "keep-token",
        label: "Tell her to keep it safe",
        reaction: "She tucks it inside her coat. \"I will not lose it,\" she says. \"I have lost everything else.\"",
        to: CABIN_NEXT,
        effects: { trust: { ilse: 2 } },
      }),
      choice({
        id: "ask-who",
        label: "Ask who gave it to her",
        reaction: "\"A man in a good coat. He paid for my ticket, and then he was gone.\" She frowns. \"His handwriting was nice.\"",
        to: CABIN_NEXT,
        effects: { trust: { ilse: 1 }, flags: ["note-05"] },
      }),
      choice({
        id: "silent",
        label: "Say nothing",
        reaction: "She puts the token back inside her coat, carefully, as though it might go off.",
        to: CABIN_NEXT,
        free: true,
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

  bench: {
    id: "bench",
    act: 1,
    speaker: "narrator",
    backdrop: "cabin",
    text: "There is one dry bench under the cabin awning and a brazier with three coals left. Nobody has claimed either. The river is already slapping harder at the hull, and the cold is coming up through the deck. Whatever you do with the warmth, somebody will see it done.",
    choices: [
      choice({
        id: "stoke",
        label: "Burn oil to stoke the brazier",
        reaction: "The coals flare. People drift toward the heat without speaking, and for a minute the ferry feels like a room.",
        to: "fog1",
        oil: 1,
        effects: { trust: { maren: 1, ilse: 1, vesper: 1 } },
      }),
      choice({
        id: "give-bench",
        label: "Offer the bench to the coldest",
        reaction: "Nobody moves at first. Then someone sits, and the rest find their places along the rail.",
        to: "fog1",
        effects: { trust: { obadiah: 1, teodor: 1 } },
      }),
      choice({
        id: "leave",
        label: "Check the ropes instead",
        reaction: "The knots hold, and the quiet does not.",
        to: "fog1",
        free: true,
      }),
    ],
  },

  // ---- Act 2 -----------------------------------------------------------------------------------------------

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
        to: SLOT6,
        oil: 1,
        effects: { flags: ["note-09"] },
      }),
      choice({
        id: "blind",
        label: "Steer blind, by the bell",
        reaction: "You steer by sound. The ferry drifts, and the current takes its time deciding.",
        to: SLOT6,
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
    skipTo: "rail_alone",
    text: "Vesper leans on the rail beside you. She said your name before you gave it. \"Where is Captain Hale?\" she asks. \"And don't tell me he's resting.\" The lamp trembles. Someone is watching from the cabin door.",
    look: {
      text: "Her ticket is stamped with Hale's own mark, and signed on the back in his hand.",
      flags: ["note-10", "look:vesper"],
    },
    choices: [
      choice({
        id: "truth",
        label: "Tell her the truth",
        reaction: "\"I don't know. His coat is on the rail.\" She breathes out. \"Then we are both in trouble.\"",
        to: SLOT7,
        effects: { trust: { vesper: 1 }, flags: ["toldvesper", "note-11"] },
      }),
      choice({
        id: "lie",
        label: "Say he is resting",
        reaction: "She almost smiles. \"Then he is the first captain who sleeps without his boots.\"",
        to: SLOT7,
        effects: { trust: { vesper: -1 }, flags: ["liedvesper"] },
      }),
      choice({
        id: "silent",
        label: "Say nothing",
        reaction: "The silence tells her something. She nods slowly and looks at the water.",
        to: SLOT7,
        free: true,
      }),
    ],
  },

  vesper_wary: {
    id: "vesper_wary",
    act: 2,
    speaker: "vesper",
    backdrop: "deck",
    rush: true,
    defaultChoice: "silent",
    requires: "vesper",
    skipTo: "rail_alone",
    text: "Vesper has not come to the rail. She stands by the cabin door with her arms folded, watching Teodor's pencil. \"You gave him the list,\" she says. It is not a question. \"So tell me something he cannot write down. Where is Captain Hale?\"",
    look: {
      text: "Her ticket is stamped with Hale's own mark, and signed on the back in his hand.",
      flags: ["note-10", "look:vesper"],
    },
    choices: [
      choice({
        id: "truth",
        label: "Tell her the truth",
        reaction: "\"I don't know. His coat is on the rail.\" She unfolds her arms, slowly. \"Then we are both in trouble.\"",
        to: SLOT7,
        effects: { trust: { vesper: 1 }, flags: ["toldvesper", "note-11"] },
      }),
      choice({
        id: "lie",
        label: "Say he is resting",
        reaction: "\"Resting,\" she says. \"Like the list is resting.\" She does not look at you again for a while.",
        to: SLOT7,
        effects: { trust: { vesper: -1 }, flags: ["liedvesper"] },
      }),
      choice({
        id: "silent",
        label: "Say nothing",
        reaction: "The silence tells her more than you meant it to. She goes back to watching the pencil.",
        to: SLOT7,
        free: true,
      }),
    ],
  },

  rail_alone: {
    id: "rail_alone",
    act: 2,
    speaker: "narrator",
    backdrop: "deck",
    text: "You lean on the rail where the fog is thinnest. Hale's coat is still there, but folded now, and it was not folded before. Somebody has been here. The deck has three sets of wet footprints and one set of bare ones, and the bare ones are the largest. You have not seen the man who made them.",
    choices: [
      choice({
        id: "follow-prints",
        label: "Follow the bare footprints",
        reaction: "They lead to the hold door and stop. Nothing is behind the door but crates, and a new smell of lamp oil.",
        to: SLOT7,
        free: true,
      }),
      choice({
        id: "take-coat",
        label: "Take Hale's coat down",
        reaction: "It is heavier than it looks. There is a pocket sewn into the lining, and the pocket is empty.",
        to: SLOT7,
        effects: { flags: ["note-02"] },
      }),
    ],
  },

  teodor_hunt: {
    id: "teodor_hunt",
    act: 2,
    speaker: "teodor",
    backdrop: "deck",
    requires: "teodor",
    skipTo: "leak",
    text: "Teodor has your passenger list in one hand and a pencil in the other. \"A name is missing,\" he says, and walks to the hold door. \"I want to see what this ferry carries. All of it.\" Somebody at the stern has gone very still. It is the loudest thing anyone has done all night.",
    look: {
      text: "Two of the names on his list are struck through in brown ink. One of them is Hale's.",
      flags: ["note-04", "look:hunt"],
    },
    choices: [
      choice({
        id: "let-search",
        label: "Let him search the hold",
        reaction: "Teodor counts crates and writes. Nobody speaks. When he is done he has a number, and he does not share it.",
        to: "leak",
        effects: { trust: { teodor: 1, obadiah: -1 } },
      }),
      choice({
        id: "block-door",
        label: "Stand in front of the hold door",
        reaction: "Teodor stops a foot from you. \"Move,\" he says, without heat. You do not. He writes that down too.",
        to: "leak",
        effects: { trust: { teodor: -2, obadiah: 1 } },
      }),
      choice({
        id: "distract",
        label: "Point out the fog is thickening",
        reaction: "He looks up. The fog has come close enough to touch. \"Later,\" he says, and means it, which is not the same as never.",
        to: "leak",
        free: true,
      }),
    ],
  },

  obadiah_deal: {
    id: "obadiah_deal",
    act: 2,
    speaker: "obadiah",
    backdrop: "deck",
    requires: "obadiah",
    skipTo: "leak",
    text: "Obadiah finds you at the rail and leans on it as if it were his. \"You saw the wax,\" he says. \"Good eyes cost money, deckhand, or they cost nothing, depending on who is buying.\" He names a figure in lamp oil, quietly. It is a generous figure. It is also the exact price of looking away.",
    look: {
      text: "The nearest crate smells of lamp oil, sweet and heavy. Forty measures, sealed in red wax.",
      flags: ["note-15", "look:deal"],
    },
    choices: [
      choice({
        id: "take-deal",
        label: "Take the oil and look away",
        reaction: "A flask changes hands, warm from his coat. \"I will remember you,\" he says, and you believe him.",
        to: "leak",
        effects: { trust: { obadiah: 2, teodor: -1 }, oil: 1 },
      }),
      choice({
        id: "refuse",
        label: "Refuse, and say so plainly",
        reaction: "\"Honest,\" he says, as if it were an illness. He taps the crate twice and goes aft. The wax looks very red.",
        to: "leak",
        effects: { trust: { obadiah: -1, teodor: 1 } },
      }),
      choice({
        id: "silent",
        label: "Say nothing",
        reaction: "He waits, then nods as if you had agreed. You have not, and that is the trouble with silence.",
        to: "leak",
        free: true,
        effects: { trust: { obadiah: 1 } },
      }),
    ],
  },

  ilse_cold: {
    id: "ilse_cold",
    act: 2,
    speaker: "ilse",
    backdrop: "deck",
    requires: "ilse",
    skipTo: "leak",
    text: "Ilse is sitting under the lifeboat with her knees pulled up and her teeth chattering. She does not complain. That is how you know she is cold. Through the cabin window you can see Maren, the case on her knee, and the one blanket. \"It is fine,\" Ilse says, in the voice of someone who has been told what fine is.",
    look: {
      text: "Her lips are blue, and her ticket is soaked through. It is not a company ticket but a handwritten pass, and the hand is Hale's.",
      flags: ["note-05", "look:ilse"],
    },
    choices: [
      choice({
        id: "coat",
        label: "Give her your coat",
        reaction: "It swallows her to the ankles. She pulls the collar up to her nose and says nothing, which for Ilse is a speech.",
        to: "leak",
        effects: { trust: { ilse: 2 } },
      }),
      choice({
        id: "fetch-maren",
        label: "Fetch Maren out of the cabin",
        reaction: "Maren looks, and does the sensible thing at once. The blanket changes owners without a word, and someone's pride takes a bruise.",
        to: "leak",
        effects: { trust: { ilse: 1, maren: -1 } },
      }),
      choice({
        id: "silent",
        label: "Say nothing",
        reaction: "You leave her under the lifeboat. When you look back she has the token out, held up like a candle.",
        to: "leak",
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

  ilse_game: {
    id: "ilse_game",
    act: 2,
    speaker: "ilse",
    backdrop: "deck",
    requires: "ilse",
    skipTo: "leak",
    text: "Ilse has found a game. She walks the rail heel to toe and counts the bolts aloud, and when she reaches the lamp she stops. \"Thirteen,\" she says. \"Same as my ticket.\" She holds the brass token to one eye like a tiny telescope. \"Do you want to play? You have to steer with your eyes shut.\" It is an invitation, and it is also a test.",
    look: {
      text: "The ticket in her pocket is stamped in Hale's own ink. He bought it himself, and he told the clerk to put her in your care.",
      flags: ["note-05", "look:game"],
    },
    choices: [
      choice({
        id: "play",
        label: "Shut your eyes and play",
        reaction: "You walk the rail blind and Ilse counts for you. She is better at it than you. When you look, she is laughing, quietly, for the first time tonight.",
        to: "leak",
        effects: { trust: { ilse: 2 } },
      }),
      choice({
        id: "ask-wheel",
        label: "Ask if she has ever steered",
        reaction: "\"Only in dreams,\" she says. \"But in dreams I am very good.\"",
        to: "leak",
        effects: { trust: { ilse: 1 } },
      }),
      choice({
        id: "silent",
        label: "Say nothing",
        reaction: "She waits. Then she shrugs, a small brave shrug, and goes back to counting bolts.",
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

  night_watch: {
    id: "night_watch",
    act: 2,
    speaker: "narrator",
    backdrop: "deck",
    text: "Between the fog and the leak there is a quiet stretch, the kind that lets people look at one another. Somebody is humming a hymn they half remember. Somebody else has taken off their boots and is holding them over the side, to see whether the river is as cold as it looks. It is. The ferry creaks on, lamp-lit and low.",
    choices: [
      choice({
        id: "hum",
        label: "Hum along with them",
        reaction: "The tune finds you faster than the words do. Someone laughs, and somebody else stops humming.",
        to: "leak",
        effects: { trust: { vesper: 1, ilse: 1 } },
      }),
      choice({
        id: "check-ropes",
        label: "Check the stern lines",
        reaction: "The lines are sound. The knot on the hold door is not yours, and not the company's either.",
        to: "leak",
        effects: { trust: { teodor: 1 } },
      }),
      choice({
        id: "watch",
        label: "Watch the water",
        reaction: "The river keeps its own counsel. You find that restful, and then you find that worrying.",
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
    requires: "obadiah",
    skipTo: "leak_plain",
    text: "A shout from below. Water is coming into the hold through the planks, and the heavy crates are dragging the stern down. Obadiah goes grey. \"Not the crates,\" he says. \"Not those.\" You have a count of eight.",
    look: {
      text: "The hold pump has been cut, not broken. The cut is clean, and it is fresh.",
      flags: ["note-14", "look:leak"],
    },
    choices: [
      choice({
        id: "bail",
        label: "Bail it out by hand",
        reaction: "You bail until your arms burn. The stern lifts a little, and then a little more.",
        to: FOG2_NEXT,
        free: true,
      }),
      choice({
        id: "throw",
        label: "Throw the cargo overboard",
        reaction: "The crates go over one by one. Obadiah does not watch. The stern rises at once.",
        to: FOG2_NEXT,
        destructive: true,
        effects: { trust: { obadiah: -3, teodor: 1, ilse: 1 }, flags: ["threwcargo"] },
      }),
      choice({
        id: "open",
        label: "Open a crate first",
        reaction: "Lamp oil, forty measures, sealed in red wax. You fill your own flask. Obadiah says nothing, loudly.",
        to: FOG2_NEXT,
        show: flag("look:leak"),
        effects: { trust: { obadiah: -1 }, flags: ["note-15"], oil: 2 },
      }),
    ],
  },

  leak_plain: {
    id: "leak_plain",
    act: 2,
    speaker: "narrator",
    backdrop: "deck",
    rush: true,
    defaultChoice: "bail",
    text: "A shout from below. Water is coming into the hold through the planks, and the stern is dragging. The hold is full of mail sacks and a few crates nobody has claimed, and everything is slowly getting heavier. You have a count of eight.",
    look: {
      text: "The hold pump has been cut, not broken. The cut is clean, and it is fresh.",
      flags: ["note-14", "look:leak"],
    },
    choices: [
      choice({
        id: "bail",
        label: "Bail it out by hand",
        reaction: "You bail until your arms burn. The stern lifts a little, and then a little more.",
        to: FOG2_NEXT,
        free: true,
      }),
      choice({
        id: "stuff",
        label: "Stuff the leak with mail sacks",
        reaction: "Mail goes into the hole in a damp, dignified heap. The flow slows, then steadies. Somebody's letters will arrive late and smelling of the river.",
        to: FOG2_NEXT,
        effects: { trust: { ilse: 1, teodor: -1 } },
      }),
      choice({
        id: "open",
        label: "Open a crate first",
        reaction: "Lamp oil, forty measures, sealed in red wax. You fill your own flask.",
        to: FOG2_NEXT,
        show: flag("look:leak"),
        effects: { flags: ["note-15"], oil: 2 },
      }),
    ],
  },

  // ---- Act 3 -----------------------------------------------------------------------------------------------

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
        to: SLOT10,
        oil: 1,
        effects: { flags: ["note-18"] },
      }),
      choice({
        id: "blind",
        label: "Steer blind, by the bell",
        reaction: "The ferry yaws. For a long minute nobody can tell which way is the bank.",
        to: SLOT10,
        free: true,
        effects: { drift: true },
      }),
    ],
  },

  fog2_lost: {
    id: "fog2_lost",
    act: 3,
    speaker: "narrator",
    backdrop: "fog",
    fog: true,
    text: "You are not where you think you are. The bank that should be on your left is on your right, or there is no bank. The bell rings twice, from two places. In the white, the ferry's own lamp looks like another ferry's, coming the other way.",
    choices: [
      choice({
        id: "burn",
        label: "Burn oil and steer by lamp",
        reaction: "A gap opens, and in it three lanterns on the far bank: gold, blue and red. They are on the wrong side of where you thought.",
        to: SLOT10,
        oil: 1,
        effects: { flags: ["note-18"] },
      }),
      choice({
        id: "blind",
        label: "Steer blind, by the bell",
        reaction: "The bell is wrong again, in a new way. The ferry turns a slow half circle, and somebody stops pretending not to be afraid.",
        to: SLOT10,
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
    rush: true,
    defaultChoice: "take-wheel",
    text: "The pilothouse door hangs open. The wheel is lashed to hold a course, not to steer one. Behind the chart-room door something knocks twice, patiently, the way a person knocks who has run out of other ways. It knocks again, sooner. You have a count of eight.",
    look: {
      text: "The chart-room key hangs on Hale's hook, under his own coat. Whoever locked him in wanted him found, eventually.",
      flags: ["note-17", "look:pilot"],
    },
    choices: [
      choice({
        id: "take-wheel",
        label: "Take the wheel yourself",
        reaction: "The wheel is heavy, then it is yours. The lashing falls away.",
        to: SLOT11,
        free: true,
        effects: { flags: ["note-16"] },
      }),
      choice({
        id: "free-hale",
        label: "Free the captain",
        reaction: "Hale stumbles out blinking. \"Who is steering?\" he rasps. \"Never mind. Keep steering.\"",
        to: SLOT11,
        show: flag("look:pilot"),
        effects: { trust: { ilse: 1 }, flags: ["wokehale"] },
      }),
      choice({
        id: "ask-vesper",
        label: "Ask Vesper to steer",
        reaction: "She takes the wheel as if she has done it before. \"Don't tell Hale,\" she says.",
        to: SLOT11,
        show: and(aboard("vesper"), trust("vesper", 3)),
        effects: { trust: { vesper: 1 }, flags: ["vesperhelm"] },
      }),
    ],
  },

  shoal: {
    id: "shoal",
    act: 3,
    speaker: "narrator",
    backdrop: "water",
    rush: true,
    defaultChoice: "push",
    text: "A grinding underfoot, then nothing. The ferry has stopped in the middle of the river, hung on a shoal the flood piled up. The current leans on the hull and the hull does not give. Somebody says a word you did not know they knew. You have a count of eight before the stern swings and a grounding becomes a wreck.",
    look: {
      text: "The shoal is the old bridge's pier, rubble and iron, and the ferry is sitting on its crown. Hale's chart marks it with a small red cross.",
      flags: ["look:shoal"],
    },
    choices: [
      choice({
        id: "push",
        label: "Push off with the poles",
        reaction: "Everyone takes a pole and leans. The ferry groans, shifts, and slides off sideways, a little the worse for it.",
        to: SLOT11,
        free: true,
        effects: { trust: { maren: 1, ilse: 1 } },
      }),
      choice({
        id: "guide",
        label: "Ask Obadiah to read the river",
        reaction: "He puts a hand in the water, then the other, and points. \"There. Where it is quietest.\" The ferry slides down a channel nobody else could see.",
        to: SLOT11,
        show: and(aboard("obadiah"), trust("obadiah", 3)),
        effects: { trust: { obadiah: 1 } },
      }),
      choice({
        id: "chart",
        label: "Steer along Hale's marked chart",
        reaction: "The red cross is a channel, not a warning. You follow it, barely, and the ferry slides free.",
        to: SLOT11,
        show: flag("look:shoal"),
        effects: { trust: { teodor: 1 } },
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
        to: LANDING,
        oil: 1,
        effects: { flags: ["note-19"] },
      }),
      choice({
        id: "blind",
        label: "Steer blind, by the bell",
        reaction: "The bell is wrong again. The ferry slides sideways into the dark.",
        to: LAST_BLIND,
        free: true,
        effects: { drift: true },
      }),
    ],
  },

  fog3_lost: {
    id: "fog3_lost",
    act: 3,
    speaker: "narrator",
    backdrop: "fog",
    fog: true,
    text: "The last fog, and you have already lost the river once tonight. You can hear the far bank before you see it: water on stone, a bell, a dog barking somewhere high. The lamp is low. The flame leans toward the shore as if it knew something.",
    choices: [
      choice({
        id: "burn",
        label: "Burn oil and steer by lamp",
        reaction: "The fog thins. The quay lamps on the town side are out, and the flood took the rest of the town's good opinion of you.",
        to: LANDING,
        oil: 1,
        effects: { flags: ["note-19"] },
      }),
      choice({
        id: "blind",
        label: "Steer blind, by the bell",
        reaction: "The bell is wrong, a third time. The ferry turns slowly, a leaf on black water.",
        to: LAST_BLIND,
        free: true,
        effects: { drift: true },
      }),
    ],
  },

  fog3_dim: {
    id: "fog3_dim",
    act: 3,
    speaker: "narrator",
    backdrop: "fog",
    fog: true,
    text: "The lamp is nearly dry. You can see the bottom of the reservoir through the brown glass, a thin gold line, and the wick is already smoking. Beyond the white you can hear the far bank: stone, a bell, a dog barking somewhere high. You can count the measures that are left on one hand.",
    choices: [
      choice({
        id: "burn",
        label: "Burn the last of the oil",
        reaction: "The flame holds exactly as long as you need it. The fog thins, and the quay lamps on the town side are out.",
        to: LANDING,
        oil: 1,
        effects: { flags: ["note-19"] },
      }),
      choice({
        id: "blind",
        label: "Steer blind, by the bell",
        reaction: "You save the oil and spend something else. The ferry slides sideways into the dark.",
        to: LAST_BLIND,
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
    text: "Lights, at last: gold, blue and red along the far bank. The old quay is dark. Everyone is waiting for you to choose where this ferry ends its night. Somebody has stopped crying. Somebody at the stern has gone quiet in a way that costs something.",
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
          { if: and(not(drifts(2)), { t: "trusted", n: 2 }), to: "end:safe-harbour" },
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
        show: FOLLOWS_VESPER,
        to: "end:far-bank",
      }),
      choice({
        id: "stay",
        label: "Hand over the wheel and stay",
        reaction: "You step back from the wheel. The ferry goes on without you.",
        show: not(FOLLOWS_VESPER),
        to: "end:quiet-shore",
      }),
    ],
  },

  landing_bailiff: {
    id: "landing_bailiff",
    act: 3,
    speaker: "teodor",
    backdrop: "bank",
    requires: "teodor",
    skipTo: "landing",
    text: "Teodor is standing at the bow with the list open and the pencil ready. The lights along the far bank are gold, blue and red, and the old quay is dark. \"I will need the quay,\" he says. \"I will need everyone to answer to their names.\" It is polite, and it is not a request. Everyone is waiting for you to choose where this ferry ends its night.",
    look: {
      text: "Your own name is on Teodor's list. The last line, in your own hand. You do not remember writing it.",
      flags: ["note-20", "look:landing"],
    },
    choices: [
      choice({
        id: "bailiff-quay",
        label: "Land where Teodor's list says",
        reaction: "The hull touches stone. Teodor steps down first, and the names begin.",
        free: true,
        to: "end:bailiffs-count",
      }),
      choice({
        id: "reeds",
        label: "Steer for the reeds",
        reaction: "The reeds close round the bow like hands. Obadiah's blue lamp answers from the dark, and Teodor writes that down.",
        to: [
          { if: and(trust("obadiah", 3), not(flag("threwcargo"))), to: "end:free-passage" },
          { to: "end:long-way-round" },
        ],
      }),
      choice({
        id: "follow-vesper",
        label: "Follow Vesper into the dark",
        reaction: "She does not look back to see if you come. You come.",
        show: FOLLOWS_VESPER,
        to: "end:far-bank",
      }),
      choice({
        id: "stay",
        label: "Hand over the wheel and stay",
        reaction: "You step back from the wheel. The ferry goes on without you.",
        show: not(FOLLOWS_VESPER),
        to: "end:quiet-shore",
      }),
    ],
  },

  landing_hale: {
    id: "landing_hale",
    act: 3,
    speaker: "narrator",
    backdrop: "bank",
    text: "Hale has the wheel, grey and silent, his boots back on. He has not asked what happened. He has asked only where the lights are. Gold, blue and red burn along the far bank, and the old quay is dark. \"Your ferry,\" he says, \"until we touch stone. Where does it end its night?\"",
    look: {
      text: "Your own name is on Teodor's list. The last line, in your own hand. Hale reads it over your shoulder and says nothing at all.",
      flags: ["note-20", "look:landing"],
    },
    choices: [
      choice({
        id: "hale-quay",
        label: "Let Hale dock at the quay",
        reaction: "Hale brings her in like a man setting down something he loves. The hull touches stone, and the ferry holds.",
        free: true,
        to: [
          { if: and(flag("handedlist"), trust("teodor", 3)), to: "end:bailiffs-count" },
          { to: "end:captains-chair" },
        ],
      }),
      choice({
        id: "hale-reeds",
        label: "Steer for the reeds",
        reaction: "Hale says nothing, then lets you have the wheel. The reeds close round the bow like hands, and a blue lamp answers.",
        to: [
          { if: and(trust("obadiah", 3), not(flag("threwcargo"))), to: "end:free-passage" },
          { to: "end:long-way-round" },
        ],
      }),
      choice({
        id: "hale-follow",
        label: "Follow Vesper into the dark",
        reaction: "Hale watches you go and lets you. \"Somebody has to,\" he says to nobody.",
        show: FOLLOWS_VESPER,
        to: "end:far-bank",
      }),
      choice({
        id: "hale-stay",
        label: "Hand over the wheel and stay",
        reaction: "You step back from the wheel. Hale takes it, and the ferry goes on.",
        show: not(FOLLOWS_VESPER),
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
        reaction: "You light the lamp one last time and pull for the shore. It is a long way, and the current has opinions.",
        oil: 1,
        // Rowing a ferry takes more than one pair of hands: it only works when three passengers will pull with you.
        to: [{ if: { t: "trusted", n: 3 }, to: "end:long-way-round" }, { to: "end:lamp-out" }],
      }),
    ],
  },
};
