import { createHash, randomBytes } from "node:crypto";
import { sql } from "./db";

const WINDOW = "15 minutes";
const PER_CLIENT = 6;
const GLOBAL = 30;

export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const real = request.headers.get("x-real-ip")?.trim() ?? "";
  const raw = forwarded || real || "unknown";
  return createHash("sha256").update(raw).digest("hex").slice(0, 32);
}

export async function unlockBlocked(key: string): Promise<boolean> {
  await sql("delete from unlock_attempts where attempted_at < now() - interval '1 day'");
  const client = await sql<{ n: string }>(
    `select count(*)::text as n from unlock_attempts
     where client_key = $1 and attempted_at > now() - interval '${WINDOW}'`,
    [key],
  );
  if (Number(client[0]?.n ?? 0) >= PER_CLIENT) return true;
  const all = await sql<{ n: string }>(
    `select count(*)::text as n from unlock_attempts
     where attempted_at > now() - interval '${WINDOW}'`,
  );
  return Number(all[0]?.n ?? 0) >= GLOBAL;
}

export async function recordFailedUnlock(key: string): Promise<void> {
  await sql("insert into unlock_attempts (id, client_key) values ($1, $2)", [randomBytes(12).toString("hex"), key]);
}

export async function clearFailedUnlocks(key: string): Promise<void> {
  await sql("delete from unlock_attempts where client_key = $1", [key]);
}

export function pauseAfterFailure(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 400));
}
