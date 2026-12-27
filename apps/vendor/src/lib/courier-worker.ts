/**
 * Runs courier files, syncs and AI histories inside the vendor app's server.
 * One loop per server: the work list is in the database, so nothing is lost
 * when the server restarts.
 */
import { runCourierWork } from "@followy/core/courier";

const EVERY = 5000;
const state = globalThis as unknown as { __followyCourierWorker?: boolean };

export function startCourierWorker() {
  // Development reloads this file; the first loop keeps running.
  if (state.__followyCourierWorker || process.env.NEXT_PHASE === "phase-production-build") return;
  state.__followyCourierWorker = true;
  let lastError = "";
  const tick = async () => {
    try {
      await runCourierWork();
      lastError = "";
    } catch (error) {
      // Such as the database being away: say it once, keep trying.
      if (String(error) !== lastError) console.error("courier work failed", error);
      lastError = String(error);
    }
    setTimeout(tick, EVERY).unref();
  };
  setTimeout(tick, EVERY).unref();
}
