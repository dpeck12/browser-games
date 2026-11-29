import type { Ending, Note } from "./types";

/** The eight endings. Which one a crossing reaches is decided by the `to` branches in scenes.ts, never by code. */
export const ENDINGS: Record<string, Ending> = {
  "safe-harbour": {
    id: "safe-harbour",
    title: "Safe Harbour",
    value: 5,
    tint: "gold",
    text: "The ferry bumps the quay and every passenger steps off dry. Maren's case, Ilse's token, Obadiah's crates, Teodor's list: all of it lands, and nobody has to lose theirs tonight. In the morning someone finds Hale's boots drying by a stove, and nobody asks why you look so tired.",
  },
  "long-way-round": {
    id: "long-way-round",
    title: "The Long Way Round",
    value: 2,
    tint: "grey",
    text: "You reach the far bank after midnight, a mile downriver from anywhere. The passengers wade ashore without looking back. Nobody is hurt, and nobody thanks you. It is a kind of success, the kind you do not describe afterwards.",
  },
  "quiet-shore": {
    id: "quiet-shore",
    title: "The Quiet Shore",
    value: 2,
    tint: "white",
    text: "You step off and the ferry crosses without you, a small gold light going out into the fog. Whatever happens on the far bank, you will hear it second-hand. For the first time all night, the river is quiet.",
  },
  "lamp-out": {
    id: "lamp-out",
    title: "Lamp Out",
    value: 1,
    tint: "red",
    text: "The ferry turns in the dark until the current gets tired of it. At dawn a fisherman finds six people asleep on the deck and a bell that will not stop swinging. You will be asked a great many questions.",
  },
  "bailiffs-count": {
    id: "bailiffs-count",
    title: "The Bailiff's Count",
    value: 3,
    tint: "teal",
    text: "Teodor reads the names at the quay, one by one, and the passengers answer one by one. Obadiah's crates are counted, Maren's case is opened, and Vesper walks off between two men with a lantern. It is all correct. You will be the only person who remembers it as a loss.",
  },
  "free-passage": {
    id: "free-passage",
    title: "Free Passage",
    value: 3,
    tint: "teal",
    text: "The reeds part for a boat that knows the way. Obadiah's crates go ashore on four backs, and he presses a flask of oil into your hand without a word. Teodor's list is wet, and for once nobody can read it.",
  },
  "captains-chair": {
    id: "captains-chair",
    title: "The Captain's Chair",
    value: 4,
    tint: "gold",
    text: "Hale takes the ferry to the quay himself, grey and silent, with his boots back on. In the morning he hands you the chair and the key and the hook it hung on. \"Somebody has to,\" he says. It is the nicest thing anyone has ever said to you.",
  },
  "far-bank": {
    id: "far-bank",
    title: "The Far Bank",
    value: 4,
    tint: "teal",
    text: "Vesper leads you along the shore to a house with every window lit. Hale's other set of books is on the table, and a place has been laid for you. \"I was never going to do this alone,\" she says. Outside, the fog begins to lift.",
  },
};

/** The twenty collectable notes. Each is set by a choice or a look in scenes.ts. */
export const NOTES: Record<string, Note> = {
  "note-01": { id: "note-01", title: "Red wax", text: "The hold door is sealed with red wax, not the company's grey." },
  "note-02": { id: "note-02", title: "Hale's coat", text: "Captain Hale's coat hangs on the rail. His boots are gone." },
  "note-03": { id: "note-03", title: "The chain", text: "Maren's case is chained to her wrist." },
  "note-04": { id: "note-04", title: "The smudged line", text: "Teodor's list has seven names, two struck through in brown ink." },
  "note-05": { id: "note-05", title: "A different hand", text: "Ilse's ticket was bought by someone else, in another hand." },
  "note-06": { id: "note-06", title: "The blue lamp", text: "Obadiah signals the far bank with a blue lamp." },
  "note-07": { id: "note-07", title: "The token", text: "Ilse sleeps with a bargeman's token in her fist." },
  "note-08": { id: "note-08", title: "Glass and straw", text: "Maren's case holds glass vials and a flood-board stamp." },
  "note-09": { id: "note-09", title: "The wrong bell", text: "In the fog the bell answers from the wrong direction." },
  "note-10": { id: "note-10", title: "Hale's mark", text: "Vesper's ticket carries Hale's own mark, signed on the back." },
  "note-11": { id: "note-11", title: "Two sets of books", text: "Vesper says Hale kept two sets of books." },
  "note-12": { id: "note-12", title: "For the far bank", text: "The medicine is for the far bank, where the water has turned bad." },
  "note-13": { id: "note-13", title: "The bent wire", text: "Obadiah can open any lock on the ferry." },
  "note-14": { id: "note-14", title: "A clean cut", text: "The hold pump was cut, not broken." },
  "note-15": { id: "note-15", title: "Forty measures", text: "The crates are lamp oil, forty measures, sealed in red wax." },
  "note-16": { id: "note-16", title: "The lashed wheel", text: "The wheel was lashed to hold a course, not to steer." },
  "note-17": { id: "note-17", title: "The key", text: "The chart-room key hangs on Hale's hook, under his own coat." },
  "note-18": { id: "note-18", title: "Three lanterns", text: "On the far bank there are three lanterns: gold, blue and red." },
  "note-19": { id: "note-19", title: "The dark quay", text: "The quay lamps on the town side are out. The flood took them." },
  "note-20": { id: "note-20", title: "Your name", text: "Your own name is the last line on Teodor's list." },
};
