import { mkdirSync, copyFileSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

const json = file => JSON.parse(readFileSync(file, "utf8"));
const { version, minAppVersion } = json("manifest.json");
const lock = json("package-lock.json");
if (json("package.json").version !== version || lock.version !== version ||
    lock.packages[""].version !== version || json("versions.json")[version] !== minAppVersion) {
  throw new Error("Inconsistent release versions. Check manifest, package, lockfile and versions.json.");
}

const distDir = "dist";
rmSync(distDir, { recursive: true, force: true });
mkdirSync(distDir, { recursive: true });

for (const file of ["main.js", "manifest.json", "styles.css"]) {
  copyFileSync(file, join(distDir, file));
}

console.log("Release assets prepared in dist/:");
console.log("- dist/main.js");
console.log("- dist/manifest.json");
console.log("- dist/styles.css");
