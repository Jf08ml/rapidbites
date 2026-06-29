// Run with: npx tsx scripts/seed.ts
// Creates the "demo" tenant and 6 sample menu items.

import * as path from "node:path";
import { Client } from "@neondatabase/serverless";
import * as dotenv from "dotenv";
import { hashPassword } from "../lib/password";

const DEMO_ADMIN = { email: "admin@demo.com", password: "demo1234" };
const DEMO_BAR = { email: "barra@demo.com", password: "demo1234" };
const DEMO_WAITER = { email: "mesero@demo.com", password: "demo1234", name: "Carlos" };

dotenv.config({ path: path.join(process.cwd(), ".env.local") });

const DEMO_TENANT = {
  slug: "demo",
  name: "Demo Burger",
};

const MENU_ITEMS = [
  {
    name: "Hamburguesa Clásica",
    description: "Carne 150g, queso cheddar, lechuga, tomate, pepinillos y salsa especial",
    price: 1200, // $12.00
    category: "Hamburguesas",
    emoji: "🍔",
  },
  {
    name: "Hamburguesa BBQ",
    description: "Carne 200g, tocino crocante, cebolla caramelizada y salsa BBQ casera",
    price: 1500,
    category: "Hamburguesas",
    emoji: "🍔",
  },
  {
    name: "Papas Fritas",
    description: "Porción grande de papas crocantes con salsa de tu elección",
    price: 400,
    category: "Acompañamientos",
    emoji: "🍟",
  },
  {
    name: "Aros de Cebolla",
    description: "Aros de cebolla empanizados y fritos, crujientes por fuera y suaves por dentro",
    price: 450,
    category: "Acompañamientos",
    emoji: "🧅",
  },
  {
    name: "Gaseosa 350ml",
    description: "Cola, Sprite o Naranja",
    price: 250,
    category: "Bebidas",
    emoji: "🥤",
  },
  {
    name: "Malteada de Vainilla",
    description: "Malteada cremosa hecha con helado artesanal de vainilla",
    price: 600,
    category: "Bebidas",
    emoji: "🥛",
  },
];

async function seed() {
  const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("❌  DATABASE_URL_UNPOOLED (or DATABASE_URL) is not set in .env.local");
    process.exit(1);
  }

  console.log("🔗  Connecting to Neon Postgres...");
  const client = new Client({ connectionString });
  await client.connect();

  // Upsert tenant
  console.log(`🏪  Creating tenant: ${DEMO_TENANT.slug}`);
  const tenantRes = await client.query(
    `INSERT INTO tenants (slug, name, enable_dinein, enable_bar)
     VALUES ($1, $2, true, true)
     ON CONFLICT (slug) DO UPDATE
       SET name = EXCLUDED.name, enable_dinein = true, enable_bar = true
     RETURNING id, slug, name`,
    [DEMO_TENANT.slug, DEMO_TENANT.name]
  );
  const tenant = tenantRes.rows[0] as { id: string; slug: string; name: string };
  console.log(`   → id: ${tenant.id}`);

  // Upsert menu items
  console.log("🍽️   Seeding menu items...");
  for (const item of MENU_ITEMS) {
    await client.query(
      `INSERT INTO menu_items (tenant_id, name, description, price, category, emoji, available)
       VALUES ($1, $2, $3, $4, $5, $6, true)
       ON CONFLICT DO NOTHING`,
      [tenant.id, item.name, item.description, item.price, item.category, item.emoji]
    );
    console.log(`   ✓ ${item.emoji} ${item.name} — $${(item.price / 100).toFixed(2)}`);
  }

  // Las bebidas se preparan en La Barra (demo de la estación opcional).
  await client.query(
    `UPDATE menu_items SET station = 'bar' WHERE tenant_id = $1 AND category = 'Bebidas'`,
    [tenant.id]
  );
  console.log("🍹  Bebidas asignadas a la estación Barra");

  // Upsert demo admin user (email + password login)
  console.log(`👤  Creating demo admin: ${DEMO_ADMIN.email}`);
  const passwordHash = await hashPassword(DEMO_ADMIN.password);
  await client.query(
    `INSERT INTO users (tenant_id, email, role, password_hash)
     VALUES ($1, $2, 'admin', $3)
     ON CONFLICT (tenant_id, email) DO UPDATE SET password_hash = EXCLUDED.password_hash`,
    [tenant.id, DEMO_ADMIN.email, passwordHash]
  );

  // Usuario de barra (rol 'bar') para probar la estación.
  console.log(`👤  Creating demo bar user: ${DEMO_BAR.email}`);
  const barHash = await hashPassword(DEMO_BAR.password);
  await client.query(
    `INSERT INTO users (tenant_id, email, role, password_hash)
     VALUES ($1, $2, 'bar', $3)
     ON CONFLICT (tenant_id, email) DO UPDATE SET password_hash = EXCLUDED.password_hash, role = 'bar'`,
    [tenant.id, DEMO_BAR.email, barHash]
  );

  // Usuario mesero CON nombre (para el selector "¿quién te atiende?").
  console.log(`👤  Creating demo waiter: ${DEMO_WAITER.email} (${DEMO_WAITER.name})`);
  const waiterHash = await hashPassword(DEMO_WAITER.password);
  await client.query(
    `INSERT INTO users (tenant_id, email, role, password_hash, name)
     VALUES ($1, $2, 'waiter', $3, $4)
     ON CONFLICT (tenant_id, email) DO UPDATE
       SET password_hash = EXCLUDED.password_hash, role = 'waiter', name = EXCLUDED.name`,
    [tenant.id, DEMO_WAITER.email, waiterHash, DEMO_WAITER.name]
  );

  console.log("\n✅  Seed complete!");
  console.log(`\n👉  Access the demo tenant (subdomain): http://demo.localhost:3000`);
  console.log(`   …or in dev without DNS:                http://localhost:3000/?slug=demo`);
  console.log(`   (the ?slug= is pinned in a cookie, so you only pass it once)`);
  console.log(`   Login at /admin/login → ${DEMO_ADMIN.email} / ${DEMO_ADMIN.password}`);
  console.log(`   Mesero: ${DEMO_WAITER.email} / ${DEMO_WAITER.password} (${DEMO_WAITER.name})  ·  Barra: ${DEMO_BAR.email} / ${DEMO_BAR.password}`);

  await client.end();
}

seed().catch((err) => {
  console.error("❌  Seed failed:", err);
  process.exit(1);
});
