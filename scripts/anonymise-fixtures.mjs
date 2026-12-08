// Anonymises recorded HenrikDev fixtures in place: every player gets a fake Riot ID (Player<N>#<1000+N>) and a fake
// PUUID derived from that fake name. The tracked player (the account in account-v1.json) is always Player0#1000.
// Original names are discovered from the data, never hard-coded. Idempotent: already-anonymised players keep their number.
// Run this after record-henrikdev-fixtures.mjs, then commit tests/fixtures.
// Usage: node scripts/anonymise-fixtures.mjs
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const fixturesDirectory = new URL("../tests/fixtures/henrikdev/", import.meta.url);
const fixtureFileNames = ["account-v1.json", "matches-v4.json", "mmr-history-v2.json"];
const fixtures = fixtureFileNames.map((fileName) => ({ fileName, data: JSON.parse(readFileSync(new URL(fileName, fixturesDirectory), "utf8")) }));

// The tracked player is the account the fixtures were recorded for; it is always Player0.
const trackedPuuid = fixtures[0].data.data.puuid;
const fakeNamePattern = /^Player(\d+)$/;

const isRiotIdentity = (value) => typeof value?.puuid === "string" && typeof value.name === "string" && typeof value.tag === "string";

function forEachIdentity(node, visit) {
  if (Array.isArray(node)) node.forEach((child) => forEachIdentity(child, visit));
  else if (node && typeof node === "object") {
    if (isRiotIdentity(node)) visit(node);
    Object.values(node).forEach((child) => forEachIdentity(child, visit));
  }
}

const fakeNumberByPuuid = new Map([[trackedPuuid, 0]]);
const originalNames = new Set();
const originalPuuids = new Set();
let highestFakeNumber = 0;

// Pass 1: keep numbers of already-fake players so reruns do not renumber.
forEachIdentity(fixtures, (identity) => {
  const fakeNumber = Number(fakeNamePattern.exec(identity.name)?.[1]);
  if (fakeNumber && identity.puuid !== trackedPuuid) {
    fakeNumberByPuuid.set(identity.puuid, fakeNumber);
    highestFakeNumber = Math.max(highestFakeNumber, fakeNumber);
  }
});
// Pass 2: number the real players in order of first appearance (the tracked player is already Player0).
forEachIdentity(fixtures, (identity) => {
  if (fakeNamePattern.test(identity.name)) return;
  if (!fakeNumberByPuuid.has(identity.puuid)) fakeNumberByPuuid.set(identity.puuid, ++highestFakeNumber);
  originalNames.add(identity.name);
  originalPuuids.add(identity.puuid);
});

// Deterministic UUIDv5-shaped PUUID derived from the fake name only.
function fakePuuid(fakeNumber) {
  const hex = createHash("sha1").update(`fragdex-fixture:Player${fakeNumber}`).digest("hex");
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

forEachIdentity(fixtures, (identity) => {
  const fakeNumber = fakeNumberByPuuid.get(identity.puuid);
  identity.name = `Player${fakeNumber}`;
  identity.tag = String(1000 + fakeNumber);
  identity.puuid = fakePuuid(fakeNumber);
});

// Safety net: no discovered original name or PUUID may survive anywhere (plain, lowercase or URL-encoded).
const serializedByFileName = fixtures.map(({ fileName, data }) => ({ fileName, text: JSON.stringify(data) }));
for (const originalName of originalNames) {
  if (originalName.length < 4) continue;
  const variants = [originalName, encodeURIComponent(originalName)].map((variant) => variant.toLowerCase());
  for (const { fileName, text } of serializedByFileName) {
    if (variants.some((variant) => text.toLowerCase().includes(variant))) throw new Error(`Original name still present in ${fileName}; aborting before write`);
  }
}
for (const originalPuuid of originalPuuids) {
  for (const { fileName, text } of serializedByFileName) {
    if (text.toLowerCase().includes(originalPuuid.toLowerCase())) throw new Error(`Original PUUID still present in ${fileName}; aborting before write`);
  }
}
for (const { fileName, text } of serializedByFileName) writeFileSync(new URL(fileName, fixturesDirectory), text);
console.log(`anonymised ${fakeNumberByPuuid.size} players (${originalNames.size} newly) in ${fixtureFileNames.join(", ")}`);
