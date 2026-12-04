import { createDb, databaseUrl } from "./db/client.js";
import { deliverDueConfirmations, loggingSender } from "./delivery.js";
import { expireDueOrders } from "./orders/service.js";

const { db, queryClient } = createDb(databaseUrl());
const sender = loggingSender();
const pollIntervalMs = 5000;
const controller = new AbortController();

process.on("SIGINT", () => controller.abort());
process.on("SIGTERM", () => controller.abort());

while (!controller.signal.aborted) {
  const expired = await expireDueOrders(db);
  if (expired > 0) console.log(`Expired ${expired} unpaid order(s).`);
  await deliverDueConfirmations(db, sender);
  await delay(pollIntervalMs, controller.signal);
}

await queryClient.end();

function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}
