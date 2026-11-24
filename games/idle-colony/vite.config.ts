import { gameConfig } from "../../vite.shared";

const config = gameConfig();

// GameMonetize serves only the files at the ZIP root: a build with an assets/
// subfolder 404s, so its build puts every file at the root.
export default ({ mode }: { mode: string }) =>
  mode === "gamemonetize" ? { ...config, build: { ...config.build, assetsDir: "" } } : config;
