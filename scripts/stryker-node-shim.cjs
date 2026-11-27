// Stryker's guard compares process.version to ">=22" with semver, which rejects a prerelease such as v27.0.0-alpha.
// Report the release version so it starts. Used only by `npm run mutation` through NODE_OPTIONS.
if (/-/.test(process.version)) Object.defineProperty(process, "version", { value: process.version.replace(/-.*$/, ""), configurable: true });
