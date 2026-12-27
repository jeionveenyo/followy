/** Starts the background job for courier data together with the server. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") (await import("./lib/courier-worker")).startCourierWorker();
}
