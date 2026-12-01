import { gameConfig, playgamaPlugin } from "../../vite.shared";
import { LEADERBOARD_ID, PLAYGAMA_PUBLIC_TOKEN } from "./src/leaderboard-id";

const config = gameConfig();

// GameMonetize serves only the files at the ZIP root: a build with an assets/
// subfolder 404s, so its build puts every file at the root.
export default ({ mode }: { mode: string }) => {
  if (mode === "gamemonetize") return { ...config, build: { ...config.build, assetsDir: "" } };
  // Playgama needs its Bridge script first in the head and a config file next to index.html; the config also
  // switches on the Bridge SaaS leaderboard of total stars (#309).
  if (mode === "playgama") {
    const leaderboard = { publicToken: PLAYGAMA_PUBLIC_TOKEN, id: LEADERBOARD_ID };
    return { ...config, plugins: [...(config.plugins ?? []), playgamaPlugin({ leaderboard })] };
  }
  return config;
};
