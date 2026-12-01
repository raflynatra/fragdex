// Anonymises recorded HenrikDev fixtures in place: every non-tracked player gets a fake Riot ID
// (Player<N>#<1000+N>) and a fake PUUID derived from that fake name. Original third-party names are
// discovered from the data, never hard-coded. Idempotent: already-anonymised players keep their number.
// tests/ is gitignored, so run this after record-henrikdev-fixtures.mjs.
// Usage: node scripts/anonymise-fixtures.mjs
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const fixturesDirectory = new URL("../tests/fixtures/henrikdev/", import.meta.url);
const fixtureFileNames = ["account-v1.json", "matches-v4.json", "mmr-history-v2.json"];
const fixtures = fixtureFileNames.map((fileName) => ({ fileName, data: JSON.parse(readFileSync(new URL(fileName, fixturesDirectory), "utf8")) }));

// The tracked player is the account the fixtures were recorded for; their identity stays as recorded.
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

const fakeIdentityByPuuid = new Map();
const originalNames = new Set();
const originalTags = new Set();
let highestFakeNumber = 0;

// Pass 1: keep numbers of already-fake players so reruns do not renumber.
forEachIdentity(fixtures, (identity) => {
  const fakeNumber = Number(fakeNamePattern.exec(identity.name)?.[1]);
  if (fakeNumber) {
    fakeIdentityByPuuid.set(identity.puuid, fakeNumber);
    highestFakeNumber = Math.max(highestFakeNumber, fakeNumber);
  }
});
// Pass 2: number the real third parties in order of first appearance.
forEachIdentity(fixtures, (identity) => {
  if (identity.puuid === trackedPuuid || fakeIdentityByPuuid.has(identity.puuid)) return;
  fakeIdentityByPuuid.set(identity.puuid, ++highestFakeNumber);
  originalNames.add(identity.name);
  originalTags.add(identity.tag);
});

// Deterministic UUIDv5-shaped PUUID derived from the fake name only.
function fakePuuid(fakeNumber) {
  const hex = createHash("sha1").update(`fragdex-fixture:Player${fakeNumber}`).digest("hex");
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

forEachIdentity(fixtures, (identity) => {
  if (identity.puuid === trackedPuuid) return;
  const fakeNumber = fakeIdentityByPuuid.get(identity.puuid);
  identity.name = `Player${fakeNumber}`;
  identity.tag = String(1000 + fakeNumber);
  identity.puuid = fakePuuid(fakeNumber);
});

// Safety net: no discovered original name may survive anywhere (plain, lowercase or URL-encoded).
const serializedByFileName = fixtures.map(({ fileName, data }) => ({ fileName, text: JSON.stringify(data) }));
for (const originalName of originalNames) {
  if (originalName.length < 4) continue;
  const variants = [originalName, encodeURIComponent(originalName)].map((variant) => variant.toLowerCase());
  for (const { fileName, text } of serializedByFileName) {
    if (variants.some((variant) => text.toLowerCase().includes(variant))) throw new Error(`Original name still present in ${fileName}; aborting before write`);
  }
}
for (const { fileName, text } of serializedByFileName) writeFileSync(new URL(fileName, fixturesDirectory), text);
console.log(`anonymised ${fakeIdentityByPuuid.size} players (${originalNames.size} newly) in ${fixtureFileNames.join(", ")}`);
