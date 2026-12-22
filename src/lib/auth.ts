import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { sql } from "./db";

const COOKIE = "fleet_session";

export type OfficePassword = {
  password: string;
  localFallback: boolean;
  missing: boolean;
};

async function localPreviewPassword(): Promise<string> {
  const dir = path.join(process.cwd(), ".pglite");
  const file = path.join(dir, "local-password");
  await mkdir(dir, { recursive: true });
  try {
    const existing = (await readFile(file, "utf8")).trim();
    if (existing.length >= 12) return existing;
  } catch {
    // First local start creates the file below.
  }
  const created = randomBytes(12).toString("base64url");
  try {
    await writeFile(file, created, { flag: "wx", mode: 0o600 });
    return created;
  } catch {
    return (await readFile(file, "utf8")).trim();
  }
}

export async function officePassword(): Promise<OfficePassword> {
  const fromEnv = process.env.ADMIN_PASSWORD?.trim() ?? "";
  if (fromEnv) return { password: fromEnv, localFallback: false, missing: false };
  const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
  const production = process.env.NODE_ENV === "production";
  if (published || production) return { password: "", localFallback: false, missing: true };
  return { password: await localPreviewPassword(), localFallback: true, missing: false };
}

export function passwordsMatch(input: string, expected: string): boolean {
  const a = createHash("sha256").update(input).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function readSessionToken(request: Request): string {
  const cookie = request.headers.get("cookie") ?? "";
  const parts = cookie.split(";").map((part) => part.trim());
  for (const part of parts) {
    if (part.startsWith(`${COOKIE}=`)) return decodeURIComponent(part.slice(COOKIE.length + 1));
  }
  return "";
}

export async function sessionOk(request: Request): Promise<boolean> {
  const token = readSessionToken(request);
  if (!token) return false;
  const rows = await sql<{ token_hash: string }>(
    "select token_hash from sessions where token_hash = $1 and expires_at > now()",
    [hashToken(token)],
  );
  return rows.length > 0;
}

export async function createSession(): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30);
  await sql("delete from sessions where expires_at <= now()");
  await sql("insert into sessions (token_hash, expires_at) values ($1, $2)", [
    hashToken(token),
    expires.toISOString(),
  ]);
  return token;
}

export async function dropSession(request: Request): Promise<void> {
  const token = readSessionToken(request);
  if (!token) return;
  await sql("delete from sessions where token_hash = $1", [hashToken(token)]);
}

export function sessionCookie(token: string, request: Request): string {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}${secure}`;
}

export function clearSessionCookie(): string {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function sameOriginWrite(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (!site) return true;
  return site === "same-origin" || site === "none";
}

export async function requireOffice(request: Request): Promise<Response | null> {
  if (request.method !== "GET" && request.method !== "HEAD" && !sameOriginWrite(request)) {
    return Response.json({ error: "This request was blocked." }, { status: 403 });
  }
  if (!(await sessionOk(request))) {
    return Response.json({ error: "Sign in with the office password." }, { status: 401 });
  }
  return null;
}
