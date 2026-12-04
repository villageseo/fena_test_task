import { customers, coupons, products } from "./schema.js";
import { seedCustomers, seedProducts } from "./seed-data.js";
import { createDb, databaseUrl, type AppDb } from "./client.js";

export async function seed(db: AppDb): Promise<void> {
  await db.transaction(async (tx) => {
    for (const customer of seedCustomers) {
      const inserted = await tx
        .insert(customers)
        .values({
          name: customer.name,
          email: customer.email,
          deliveryCountry: customer.deliveryCountry,
          orderCurrency: customer.orderCurrency,
          completedOrdersCount: customer.completedOrdersCount,
          abandonedOrdersCount: customer.abandonedOrdersCount,
        })
        .onConflictDoNothing({ target: customers.email })
        .returning({ id: customers.id });
      const row = inserted[0];
      if (!row) continue;
      await tx.insert(coupons).values(
        customer.coupons.map((coupon) => ({
          customerId: row.id,
          code: coupon.code,
          expired: coupon.expired,
          discountPercentage: coupon.discountPercentage,
          category: coupon.category,
        })),
      );
    }

    for (const product of seedProducts) {
      await tx
        .insert(products)
        .values({
          name: product.name,
          shortDescription: product.shortDescription,
          inStock: product.inStock,
          allowSellingWhenOutOfStock: product.allowSellingWhenOutOfStock,
          category: product.category,
          gbpMinor: product.gbpMinor,
          eurMinor: product.eurMinor,
        })
        .onConflictDoNothing({ target: products.name });
    }
  });
}

const isDirectRun = process.argv[1]?.endsWith("seed.ts") || process.argv[1]?.endsWith("seed.js");
if (isDirectRun) {
  const { db, queryClient } = createDb(databaseUrl());
  await seed(db);
  await queryClient.end();
}
