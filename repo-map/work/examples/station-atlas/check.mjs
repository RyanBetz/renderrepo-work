import { readFileSync } from "node:fs";

const csv = readFileSync(new URL("./stations.csv", import.meta.url), "utf8").trim().split(/\n/).slice(1);
const expected = { north: "North Terminal", south: "South Terminal" };
const rows = Object.fromEntries(csv.map(line => line.split(",")));
const failures = Object.entries(expected).filter(([id, name]) => rows[id] !== name);
if (failures.length) {
  console.error("FAIL " + failures.map(([id, name]) => id + " expected " + name + " got " + rows[id]).join("; "));
  process.exit(1);
}
console.log("PASS station names match README");
