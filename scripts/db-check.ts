// Phase 0 smoke test: `npm run db:check` runs `select 1` against both Neon URLs.
import postgres from "postgres";

async function check(name: string) {
  const url = process.env[name];
  if (!url) {
    console.log(`${name}: not set`);
    return false;
  }
  const sql = postgres(url, { prepare: false, max: 1 });
  try {
    const [row] = await sql`select 1 as ok, version() as version`;
    console.log(`${name}: ok (${String(row.version).split(" ").slice(0, 2).join(" ")})`);
    return true;
  } catch (err) {
    console.log(`${name}: FAILED — ${(err as Error).message}`);
    return false;
  } finally {
    await sql.end();
  }
}

async function main() {
  const results = [await check("DATABASE_URL"), await check("DATABASE_URL_DIRECT")];
  process.exit(results.every(Boolean) ? 0 : 1);
}

main();
