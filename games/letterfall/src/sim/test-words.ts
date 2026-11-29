import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { WordList } from "./words";

/** The shipped word list, loaded once for the sim tests. */
export const WORDS = WordList.parse(readFileSync(fileURLToPath(new URL("../../public/words.txt", import.meta.url)), "utf8"));
