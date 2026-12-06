import { gameConfig, playgamaPlugin } from "../../vite.shared";

const config = gameConfig();

// Playgama needs its Bridge script first in <head> and a config file in the zip (same as Merge Dock).
export default ({ mode }: { mode: string }) => {
  if (mode === "playgama") return { ...config, plugins: [...(config.plugins ?? []), playgamaPlugin()] };
  return config;
};
