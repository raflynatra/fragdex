// Records real HenrikDev responses as test fixtures. Read-only: 3 API calls.
// Usage: node scripts/record-henrikdev-fixtures.mjs <name#tag> <region>
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";

const [riotId, region] = process.argv.slice(2);
if (!riotId?.includes("#") || !region) throw new Error("Usage: node scripts/record-henrikdev-fixtures.mjs <name#tag> <region>");

const envLine = readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/).find((line) => line.startsWith("HENRIKDEV_API_KEY="));
const apiKey = envLine?.slice("HENRIKDEV_API_KEY=".length).trim();
if (!apiKey) throw new Error("HENRIKDEV_API_KEY is empty in .env.local");

const fixturesDirectory = new URL("../tests/fixtures/henrikdev/", import.meta.url);
mkdirSync(fixturesDirectory, { recursive: true });

async function fetchAndSave(path, fileName) {
  const response = await fetch(`https://api.henrikdev.xyz${path}`, { headers: { Authorization: apiKey } });
  const rateLimitHeaders = ["ratelimit-policy", "x-ratelimit-limit", "x-ratelimit-remaining", "x-ratelimit-reset"]
    .map((headerName) => `${headerName}=${response.headers.get(headerName)}`).join(" ");
  const body = await response.text();
  writeFileSync(new URL(fileName, fixturesDirectory), body);
  console.log(`${response.status} ${path.replace(/[0-9a-f-]{36}/, "<puuid>")} -> ${fileName} (${(body.length / 1024).toFixed(0)} KB) ${rateLimitHeaders}`);
  if (!response.ok) throw new Error(`HenrikDev ${response.status}: ${body.slice(0, 300)}`);
  return JSON.parse(body);
}

const [name, tag] = riotId.split("#");
const account = await fetchAndSave(`/valorant/v1/account/${encodeURIComponent(name)}/${encodeURIComponent(tag)}`, "account-v1.json");
const puuid = account.data.puuid;
await fetchAndSave(`/valorant/v4/by-puuid/matches/${region}/pc/${puuid}?size=10`, "matches-v4.json");
await fetchAndSave(`/valorant/v2/by-puuid/mmr-history/${region}/pc/${puuid}`, "mmr-history-v2.json");
