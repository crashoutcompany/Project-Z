import { PrismaClient } from "./generated/client/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import { neonConfig } from "@neondatabase/serverless";
import ws from "ws";

// Attempt to load environment files if running outside Next.js (e.g. standalone scripts, seed, migrations)
if (!process.env.DATABASE_URL) {
  try {
    process.loadEnvFile?.(".env.local");
  } catch {}
  try {
    process.loadEnvFile?.(".env");
  } catch {}
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error(
    "DATABASE_URL environment variable is not defined. Please check your .env or .env.local file.",
  );
}

// Configure Neon for WebSocket connections
neonConfig.webSocketConstructor = ws;
// To work in edge environments (Cloudflare Workers, Vercel Edge, etc.), enable querying over fetch
neonConfig.poolQueryViaFetch = true;

// Create Neon adapter for serverless PostgreSQL
const adapter = new PrismaNeon({ connectionString });

// Card.printGroupKey is only read by the /me collection query and the
// backfill, which select it explicitly. Omitting it everywhere else keeps it
// out of catalog payloads and lets builds run against a database that has not
// applied its migration yet (the CI build prerenders /builder).
const createClient = () =>
  new PrismaClient({ adapter, omit: { card: { printGroupKey: true } } });

// Type definitions
declare global {
  var prisma: ReturnType<typeof createClient> | undefined;
}

// Initialize Prisma Client with the Neon adapter
const prisma = global.prisma ?? createClient();

if (process.env.NODE_ENV === "development") global.prisma = prisma;

export default prisma;
