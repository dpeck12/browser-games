import { gameConfig, playgamaPlugin } from "../../vite.shared";

const config = gameConfig();

// GameMonetize serves only the files at the ZIP root: a build with an assets/
// subfolder 404s, so its build puts every file at the root.
export default ({ mode }: { mode: string }) => {
  if (mode === "gamemonetize") return { ...config, build: { ...config.build, assetsDir: "" } };
  // Playgama needs its Bridge script first in the head and a config file next to index.html.
  if (mode === "playgama") return { ...config, plugins: [...(config.plugins ?? []), playgamaPlugin()] };
  return config;
};
