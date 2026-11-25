/**
 * Shared screen-size matrix for display tests. One line per device; portrait
 * and landscape variants are generated. Add a device here and every game is
 * tested on it.
 *
 * Select with env DEVICES: "quick" (default), "all", or a comma list of
 * profile names or groups (phone, tablet, desktop, portal).
 */
export type Group = "phone" | "tablet" | "desktop" | "portal";

export interface DeviceSpec {
  name: string;
  group: Group;
  /** CSS pixels. Phones and tablets are declared portrait; desktop and portal as shown. */
  width: number;
  height: number;
  dpr: number;
  touch: boolean;
  /** Orientations to test. Desktop and portal sizes are landscape only. */
  orientations: ("portrait" | "landscape")[];
  /** Part of the fast default set. */
  quick?: boolean;
}

export interface Device {
  /** e.g. "iphone-15-portrait" */
  id: string;
  spec: DeviceSpec;
  orientation: "portrait" | "landscape";
  width: number;
  height: number;
  dpr: number;
  touch: boolean;
}

const BOTH: DeviceSpec["orientations"] = ["portrait", "landscape"];
const LAND: DeviceSpec["orientations"] = ["landscape"];

export const DEVICE_SPECS: DeviceSpec[] = [
  // Phones (CSS px, portrait)
  { name: "small-android", group: "phone", width: 360, height: 640, dpr: 2, touch: true, orientations: BOTH },
  { name: "iphone-se", group: "phone", width: 375, height: 667, dpr: 2, touch: true, orientations: BOTH, quick: true },
  { name: "iphone-15", group: "phone", width: 393, height: 852, dpr: 3, touch: true, orientations: BOTH, quick: true },
  { name: "pixel-7", group: "phone", width: 412, height: 915, dpr: 2.625, touch: true, orientations: BOTH },
  { name: "galaxy-fold-cover", group: "phone", width: 280, height: 653, dpr: 3, touch: true, orientations: BOTH },
  // Tablets
  { name: "ipad", group: "tablet", width: 768, height: 1024, dpr: 2, touch: true, orientations: BOTH, quick: true },
  { name: "ipad-pro-11", group: "tablet", width: 834, height: 1194, dpr: 2, touch: true, orientations: BOTH },
  // Desktop
  { name: "laptop", group: "desktop", width: 1366, height: 768, dpr: 1, touch: false, orientations: LAND, quick: true },
  { name: "desktop-1080", group: "desktop", width: 1920, height: 1080, dpr: 1, touch: false, orientations: LAND },
  { name: "ultrawide", group: "desktop", width: 2560, height: 1080, dpr: 1, touch: false, orientations: LAND },
  // Portal iframe embed sizes (see docs/crazygames-checklist.md)
  { name: "cg-mobile-800x450", group: "portal", width: 800, height: 450, dpr: 1, touch: true, orientations: LAND, quick: true },
  { name: "cg-907x510", group: "portal", width: 907, height: 510, dpr: 1, touch: false, orientations: LAND },
  { name: "cg-1280x720", group: "portal", width: 1280, height: 720, dpr: 1, touch: false, orientations: LAND },
  { name: "cg-1920x1080", group: "portal", width: 1920, height: 1080, dpr: 1, touch: false, orientations: LAND },
];

function expand(spec: DeviceSpec): Device[] {
  return spec.orientations.map((orientation) => {
    const short = Math.min(spec.width, spec.height);
    const long = Math.max(spec.width, spec.height);
    const portraitFirst = spec.group === "phone" || spec.group === "tablet";
    const [w, h] = portraitFirst
      ? orientation === "portrait"
        ? [short, long]
        : [long, short]
      : [spec.width, spec.height];
    return { id: `${spec.name}-${orientation}`, spec, orientation, width: w, height: h, dpr: spec.dpr, touch: spec.touch };
  });
}

export function selectDevices(selector: string = process.env.DEVICES ?? "quick"): Device[] {
  const wanted = selector.split(",").map((s) => s.trim()).filter(Boolean);
  const specs = DEVICE_SPECS.filter((s) => {
    if (wanted.includes("all")) return true;
    if (wanted.includes("quick") && s.quick) return true;
    return wanted.includes(s.name) || wanted.includes(s.group);
  });
  if (specs.length === 0) {
    throw new Error(
      `DEVICES="${selector}" matched nothing. Use quick, all, a group (phone, tablet, desktop, portal) or profile names.`,
    );
  }
  return specs.flatMap(expand);
}
