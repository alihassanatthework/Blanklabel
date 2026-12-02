// Runs the stock/order tests against the real DATABASE_URL, but inside a throwaway schema that is dropped afterwards.
// Usage: tsx --env-file=.env.local scripts/run-test-in-schema.mts
import { spawnSync } from "node:child_process";
import pg from "pg";

const base = process.env.DATABASE_URL;
if (!base) throw new Error("DATABASE_URL is not set");
const schema = `bltest_${Date.now()}`;
const admin = new pg.Client({ connectionString: base });
await admin.connect();
const v = (await admin.query("select version()")).rows[0].version;
console.log("Connected:", v.split(" on ")[0]);
await admin.query(`create schema ${schema}`);

const u = new URL(base);
u.searchParams.set("options", `-c search_path=${schema}`);
const res = spawnSync("npx", ["tsx", "--conditions=react-server", "scripts/test-oversell.mts"], {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, DATABASE_URL: u.toString() },
});
await admin.query(`drop schema ${schema} cascade`);
await admin.end();
console.log(`Test schema ${schema} dropped.`);
process.exit(res.status ?? 1);
