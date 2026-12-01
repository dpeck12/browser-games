import { gameConfig, playgamaPlugin, rosebudLayoutPlugin } from "../../vite.shared";

const config = gameConfig();

// GameMonetize serves only the files at the ZIP root: a build with an assets/
// subfolder 404s, so its build puts every file at the root.
// Playgama needs its Bridge script first in <head> and a config file in the zip.
// Rosebud takes media only under assets/ and no .md or .txt files (#307).
export default ({ mode }: { mode: string }) => {
  if (mode === "rosebud") return { ...config, plugins: [...(config.plugins ?? []), rosebudLayoutPlugin()] };
  if (mode === "gamemonetize") return { ...config, build: { ...config.build, assetsDir: "" } };
  if (mode === "playgama") return { ...config, plugins: [...(config.plugins ?? []), playgamaPlugin()] };
  return config;
};
