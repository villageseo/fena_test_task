import { MAX_CONFIRMATION_ATTEMPTS } from "@fena/domain";
import { sql } from "drizzle-orm";
import type { AppDb } from "./db/client.js";
import { confirmations, mailbox, orders } from "./db/schema.js";

export type ConfirmationMessage = {
  toEmail: string;
  subject: string;
  body: string;
  orderId: string;
};

export type ConfirmationSender = (message: ConfirmationMessage) => Promise<void>;

export function loggingSender(log: (line: string) => void = console.log): ConfirmationSender {
  return async (message) => {
    log(`Delivering email to ${message.toEmail} for order ${message.orderId}: ${message.subject}`);
  };
}

export function defaultBackoffMs(attempt: number): number {
  return 1000 * 2 ** (attempt - 1);
}

type Claimed = {
  id: string;
  order_id: string;
  attempts: number;
  subject: string;
  body: string;
};

export async function deliverDueConfirmations(
  db: AppDb,
  sender: ConfirmationSender,
  options?: { backoffMs?: (attempt: number) => number },
): Promise<number> {
  const backoffMs = options?.backoffMs ?? defaultBackoffMs;
  let delivered = 0;

  for (let guard = 0; guard < 50; guard += 1) {
    const claimed = await claimConfirmation(db);
    if (!claimed) return delivered;
    const [order] = await db
      .select({ email: orders.email })
      .from(orders)
      .where(sql`${orders.id} = ${claimed.order_id}`);
    const toEmail = order?.email ?? "";
    try {
      await sender({
        toEmail,
        subject: claimed.subject,
        body: claimed.body,
        orderId: claimed.order_id,
      });
      await db.insert(mailbox).values({
        confirmationId: claimed.id,
        toEmail,
        subject: claimed.subject,
        body: claimed.body,
      });
      await db
        .update(confirmations)
        .set({ status: "delivered", lastError: null, updatedAt: sql`now()` })
        .where(sql`${confirmations.id} = ${claimed.id}`);
      delivered += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : "delivery failed";
      if (claimed.attempts >= MAX_CONFIRMATION_ATTEMPTS) {
        await db
          .update(confirmations)
          .set({ status: "undelivered", lastError: message, updatedAt: sql`now()` })
          .where(sql`${confirmations.id} = ${claimed.id}`);
      } else {
        const wait = backoffMs(claimed.attempts);
        await db
          .update(confirmations)
          .set({
            status: "retrying",
            lastError: message,
            nextAttemptAt: sql`now() + (${wait} || ' milliseconds')::interval`,
            updatedAt: sql`now()`,
          })
          .where(sql`${confirmations.id} = ${claimed.id}`);
      }
    }
  }

  return delivered;
}

async function claimConfirmation(db: AppDb): Promise<Claimed | null> {
  const rows = await db.execute<Claimed>(sql`
    update confirmations
    set status = 'retrying',
        attempts = attempts + 1,
        updated_at = now()
    where id = (
      select id from confirmations
      where status in ('queued', 'retrying')
        and attempts < ${MAX_CONFIRMATION_ATTEMPTS}
        and next_attempt_at <= now()
      order by next_attempt_at
      for update skip locked
      limit 1
    )
    returning id, order_id, attempts, subject, body
  `);
  return rows[0] ?? null;
}
