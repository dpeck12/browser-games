import { buildBank, type RawFile } from "./questions";

/** The content files, bundled. The only place that touches Vite's glob, so the rest of the sim runs in plain Node. */
const modules = import.meta.glob<RawFile>("../../content/questions/*.json", { eager: true, import: "default" });

export const RAW_FILES: readonly RawFile[] = Object.entries(modules)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, file]) => file);

export const BANK = buildBank(RAW_FILES);
