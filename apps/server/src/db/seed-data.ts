export const seedCustomers = [
  {
    name: "Ada Lovelace",
    email: "ada@example.com",
    deliveryCountry: "GB",
    orderCurrency: "GBP",
    completedOrdersCount: 2,
    abandonedOrdersCount: 1,
    coupons: [
      { code: "SAVE10", expired: false, discountPercentage: 10, category: null },
      { code: "CHAIR20", expired: false, discountPercentage: 20, category: "furniture" },
      { code: "OLD15", expired: true, discountPercentage: 15, category: null },
    ],
  },
  {
    name: "Sean Murphy",
    email: "sean@example.com",
    deliveryCountry: "IE",
    orderCurrency: "EUR",
    completedOrdersCount: 0,
    abandonedOrdersCount: 0,
    coupons: [{ code: "TECH5", expired: false, discountPercentage: 5, category: "electronics" }],
  },
] as const;

export type SeedProduct = {
  name: string;
  shortDescription: string;
  inStock: number;
  allowSellingWhenOutOfStock: boolean;
  category: "furniture" | "electronics" | null;
  gbpMinor: number | null;
  eurMinor: number | null;
};

const fixtures: SeedProduct[] = [
  {
    name: "Oak chair",
    shortDescription: "Solid oak side chair.",
    inStock: 5,
    allowSellingWhenOutOfStock: false,
    category: "furniture",
    gbpMinor: 4500,
    eurMinor: 5200,
  },
  {
    name: "Desk lamp",
    shortDescription: "Adjustable desk lamp.",
    inStock: 0,
    allowSellingWhenOutOfStock: false,
    category: "furniture",
    gbpMinor: 2500,
    eurMinor: 2900,
  },
  {
    name: "USB cable",
    shortDescription: "One metre USB cable.",
    inStock: 0,
    allowSellingWhenOutOfStock: true,
    category: "electronics",
    gbpMinor: 800,
    eurMinor: 900,
  },
  {
    name: "UK-only gadget",
    shortDescription: "Priced in pounds only.",
    inStock: 10,
    allowSellingWhenOutOfStock: false,
    category: "electronics",
    gbpMinor: 15000,
    eurMinor: null,
  },
  {
    name: "Plain crate",
    shortDescription: "Uncategorised storage crate.",
    inStock: 4,
    allowSellingWhenOutOfStock: false,
    category: null,
    gbpMinor: 1200,
    eurMinor: 1400,
  },
];

const moreProducts: SeedProduct[] = [
  ["Walnut stool", "Low stool in oiled walnut.", 8, false, "furniture", 3800, 4400],
  ["Pine bookshelf", "Four-shelf bookcase in pine.", 3, false, "furniture", 8900, 10200],
  ["Linen cushion", "Square cushion in natural linen.", 14, false, "furniture", 1800, 2100],
  ["Oak side table", "Small round table in oak.", 4, false, "furniture", 7200, 8300],
  ["Beech coat rack", "Wall rack with five hooks.", 6, false, "furniture", 3400, 3900],
  ["Wool throw", "Soft throw in undyed wool.", 9, false, "furniture", 4200, 4800],
  ["Ceramic lamp", "Table lamp with a ceramic base.", 0, false, "furniture", 3100, 3600],
  ["Maple desk", "Writing desk in solid maple.", 2, false, "furniture", 24000, 27600],
  ["Birch shelf", "Floating shelf in birch ply.", 5, false, "furniture", 5600, 6400],
  ["Velvet armchair", "Low armchair in olive velvet.", 2, false, "furniture", 18000, 20700],
  ["Ash dining bench", "Bench seating for two.", 3, false, "furniture", 9600, 11000],
  ["Cork board", "Framed cork pinboard.", 11, false, "furniture", 1500, 1700],
  ["Garden bench", "Slatted bench for a patio.", 2, false, "furniture", 12500, 14400],
  ["Hall mirror", "Tall mirror in an oak frame.", 4, false, "furniture", 6800, 7800],
  ["Rattan chair", "Indoor chair in natural rattan.", 3, false, "furniture", 7900, 9100],
  ["Kids stool", "Sturdy stool for a child's room.", 7, false, "furniture", 2200, 2500],
  ["Bedside table", "One-drawer table in oak.", 6, false, "furniture", 5400, 6200],
  ["Ladder shelf", "Leaning shelf for books.", 1, false, "furniture", 11200, 12900],
  ["Wireless mouse", "Quiet wireless mouse.", 20, false, "electronics", 1600, 1800],
  ["Compact keyboard", "Low-profile keyboard.", 12, false, "electronics", 3200, 3700],
  ["HDMI cable", "Two metre HDMI cable.", 30, false, "electronics", 900, 1000],
  ["Power bank", "10,000 mAh power bank.", 15, false, "electronics", 2800, 3200],
  ["Bluetooth speaker", "Small speaker for a desk.", 8, false, "electronics", 4500, 5200],
  ["Webcam", "1080p webcam with a clip.", 6, false, "electronics", 3900, 4500],
  ["LED strip", "Two metre warm-white strip.", 0, true, "electronics", 2100, 2400],
  ["Headphones", "Over-ear headphones.", 7, false, "electronics", 5900, 6800],
  ["Smart plug", "Wi-Fi plug for a lamp.", 18, false, "electronics", 1400, 1600],
  ["USB hub", "Four-port USB hub.", 10, false, "electronics", 1900, 2200],
  ["Monitor light", "Light bar for a monitor.", 5, false, "electronics", 3600, 4100],
  ["Ethernet adapter", "USB ethernet adapter.", 16, false, "electronics", 1200, 1400],
  ["Phone charger", "20W USB charger.", 22, false, "electronics", 1100, 1300],
  ["Wireless buds", "In-ear buds with a case.", 4, false, "electronics", 7400, 8500],
  ["Packing paper", "A roll of plain packing paper.", 40, false, null, 600, 700],
  ["Linen napkins", "Set of four, priced in euro only.", 12, false, null, null, 900],
  ["Kitchen scale", "Digital scale, priced in pounds only.", 6, false, "electronics", 3200, null],
].map(
  ([name, shortDescription, inStock, allowSellingWhenOutOfStock, category, gbpMinor, eurMinor]): SeedProduct => ({
    name: String(name),
    shortDescription: String(shortDescription),
    inStock: Number(inStock),
    allowSellingWhenOutOfStock: Boolean(allowSellingWhenOutOfStock),
    category: category as SeedProduct["category"],
    gbpMinor: gbpMinor === null ? null : Number(gbpMinor),
    eurMinor: eurMinor === null ? null : Number(eurMinor),
  }),
);

export const seedProducts: SeedProduct[] = [...fixtures, ...moreProducts];
