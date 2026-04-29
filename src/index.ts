/**
 * <summary>Cron entrypoint for daily-journal-consolidator (Workflow C).
 * Runs once a night at 00:00 America/New_York.</summary>
 */
import "dotenv/config";
import cron from "node-cron";
import { runOneCycle } from "./workflow.js";

const CRON = process.env.SCHEDULE_CRON || "0 0 * * *";
const TZ = process.env.SCHEDULE_TZ || "America/New_York";

async function main() {
  if (process.argv.includes("--once")) { await runOneCycle(); return; }
  console.log(`[daily-journal-consolidator] cron \"${CRON}\" tz=${TZ}`);
  cron.schedule(CRON, async () => {
    try { await runOneCycle(); } catch (e) { console.error(e); }
  }, { timezone: TZ });
}
main().catch((e) => { console.error(e); process.exit(1); });
