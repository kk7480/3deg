import app from "./app";
import { logger } from "./lib/logger";
import { tick } from "./threedeg/crm";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});

// 3 Degrees sequence scheduler: sends due emails. Safe on several instances (each send is claimed atomically);
// set OUTREACH_SCHEDULER=off to run it elsewhere.
if (process.env["OUTREACH_SCHEDULER"] !== "off") {
  const every = Number(process.env["TICK_MS"] ?? 15_000);
  setInterval(() => {
    tick().catch((err) => logger.error({ err }, "Outreach scheduler tick failed"));
  }, every).unref();
}
