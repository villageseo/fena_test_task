import cors from "@fastify/cors";
import { ZodError, z } from "zod";
import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
import type { AppDb } from "./db/client.js";
import { AppError, fail } from "./errors.js";
import {
  attemptPayment,
  getOrder,
  listCustomers,
  listOrders,
  listProducts,
  placeOrder,
  quotePlacement,
  refundOrder,
} from "./orders/service.js";

const placeSchema = z.object({
  email: z.string().min(1),
  lines: z.array(
    z.object({
      productId: z.string().uuid(),
      quantity: z.number(),
    }),
  ),
  couponCode: z.string().nullable().optional(),
  deliveryCountry: z.enum(["GB", "IE"]).optional(),
  currency: z.enum(["GBP", "EUR"]).optional(),
});

const paymentSchema = z.object({
  outcome: z.enum(["succeeded", "failed"]),
});

export function buildApp(options: { db: AppDb; logger?: boolean; origin?: string }): FastifyInstance {
  const app = Fastify({ logger: options.logger ?? false });
  const origin = options.origin ?? process.env.WEB_ORIGIN ?? "http://localhost:5173";

  void app.register(cors, { origin: [origin, "http://127.0.0.1:5173"] });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      return reply.code(error.statusCode).send({ code: error.code, message: error.message });
    }
    if (error instanceof ZodError) {
      return reply.code(400).send({
        code: "invalid_request",
        message: error.issues.map((issue) => issue.message).join(" "),
      });
    }
    request.log.error(error);
    return reply.code(500).send({ code: "internal_error", message: "Something went wrong." });
  });

  app.get("/customers", async () => listCustomers(options.db));
  app.get("/products", async (request) => {
    const query = z
      .object({
        page: z.coerce.number().int().min(1).default(1),
        pageSize: z.coerce.number().int().min(1).max(100).default(12),
        category: z.enum(["furniture", "electronics", "none"]).optional(),
      })
      .parse(request.query);
    return listProducts(options.db, query);
  });

  app.post("/orders/quote", async (request) => quotePlacement(options.db, placeSchema.parse(request.body)));

  app.post("/orders", async (request, reply) => {
    const order = await placeOrder(options.db, placeSchema.parse(request.body));
    return reply.code(201).send(order);
  });

  app.get("/orders", async (request) => listOrders(options.db, signedInEmail(request)));

  app.get("/orders/:id", async (request) => {
    const params = z.object({ id: z.string().uuid() }).parse(request.params);
    return ownOrder(options.db, params.id, signedInEmail(request));
  });

  app.post("/orders/:id/payment-attempts", async (request) => {
    const params = z.object({ id: z.string().uuid() }).parse(request.params);
    const email = signedInEmail(request);
    await ownOrder(options.db, params.id, email);
    const body = paymentSchema.parse(request.body);
    return attemptPayment(options.db, params.id, body.outcome);
  });

  app.post("/orders/:id/refunds", async (request) => {
    const params = z.object({ id: z.string().uuid() }).parse(request.params);
    await ownOrder(options.db, params.id, signedInEmail(request));
    return refundOrder(options.db, params.id);
  });

  return app;
}

function signedInEmail(request: FastifyRequest): string {
  const raw = request.headers["x-customer-email"];
  const value = Array.isArray(raw) ? raw[0] : raw;
  const email = typeof value === "string" ? value.trim() : "";
  if (!email) fail("sign_in_required", 401);
  return email;
}

async function ownOrder(db: AppDb, orderId: string, email: string) {
  const order = await getOrder(db, orderId);
  if (order.email !== email) fail("not_found", 404);
  return order;
}
