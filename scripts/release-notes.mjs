import { readFileSync } from "node:fs";

const { version } = JSON.parse(readFileSync("manifest.json", "utf8"));
const sections = readFileSync("CHANGELOG.md", "utf8").split(/^## /m);
const section = sections.find(entry => entry.split(/\r?\n/, 1)[0].trim() === version);
const notes = section?.slice(section.indexOf("\n") + 1).trim();
if (!notes) throw new Error("Missing changelog entry for " + version);
console.log(notes);
