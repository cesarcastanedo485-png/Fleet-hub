import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { sql } from "./db";

const scrypt = promisify(scryptCallback);
const SESSION_SECONDS = 60 * 60 * 12;
const MIN_PASSWORD = 11;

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

async function storedPasswordHash(): Promise<string> {
  const rows = await sql<{ value: string }>("select value from settings where key = $1", ["office_password"]);
  return rows[0]?.value ?? "";
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scrypt(password, salt, 32)) as Buffer;
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

async function hashMatches(password: string, stored: string): Promise<boolean> {
  const [scheme, salt, hex] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hex) return false;
  const derived = (await scrypt(password, salt, 32)) as Buffer;
  const expected = Buffer.from(hex, "hex");
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

export async function officePasswordConfigured(): Promise<boolean> {
  if (await storedPasswordHash()) return true;
  return !(await officePassword()).missing;
}

export async function verifyOfficePassword(input: string): Promise<boolean> {
  if (!input || input.length > 200) return false;
  const stored = await storedPasswordHash();
  if (stored) return hashMatches(input, stored);
  const gate = await officePassword();
  if (gate.missing) return false;
  return passwordsMatch(input, gate.password);
}

export function passwordNeedsChange(password: string): boolean {
  return password.trim().length < MIN_PASSWORD;
}

export async function changeOfficePassword(current: string, next: string): Promise<void> {
  if (!(await verifyOfficePassword(current))) throw new Error("The current password did not match.");
  const clean = next.trim();
  if (clean.length < MIN_PASSWORD) throw new Error("Use more than 10 characters for the new password.");
  if (clean.length > 200) throw new Error("That password is too long.");
  if (await verifyOfficePassword(clean)) throw new Error("Pick a different password.");
  await sql(
    `insert into settings (key, value) values ($1, $2)
     on conflict (key) do update set value = excluded.value`,
    ["office_password", await hashPassword(clean)],
  );
  await sql("delete from sessions");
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

export async function sessionMustChangePassword(request: Request): Promise<boolean> {
  const token = readSessionToken(request);
  if (!token) return false;
  const rows = await sql<{ must_change_password: boolean }>(
    "select must_change_password from sessions where token_hash = $1 and expires_at > now()",
    [hashToken(token)],
  );
  return rows[0]?.must_change_password === true;
}

export async function createSession(mustChangePassword = false): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + SESSION_SECONDS * 1000);
  await sql("delete from sessions where expires_at <= now()");
  await sql("insert into sessions (token_hash, expires_at, must_change_password) values ($1, $2, $3)", [
    hashToken(token),
    expires.toISOString(),
    mustChangePassword,
  ]);
  return token;
}

export async function dropSession(request: Request): Promise<void> {
  const token = readSessionToken(request);
  if (!token) return;
  await sql("delete from sessions where token_hash = $1", [hashToken(token)]);
}

function cookieSecure(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
  const https = forwarded === "https" || new URL(request.url).protocol === "https:" || published;
  return https ? "; Secure" : "";
}

export function sessionCookie(token: string, request: Request): string {
  return `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_SECONDS}${cookieSecure(request)}`;
}

export function clearSessionCookie(request: Request): string {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${cookieSecure(request)}`;
}

export function sameOriginWrite(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (!site) return true;
  return site === "same-origin" || site === "none";
}

export async function requireOffice(
  request: Request,
  options?: { allowPasswordChange?: boolean },
): Promise<Response | null> {
  if (request.method !== "GET" && request.method !== "HEAD" && !sameOriginWrite(request)) {
    return Response.json({ error: "This request was blocked." }, { status: 403 });
  }
  if (!(await sessionOk(request))) {
    return Response.json({ error: "Sign in with the office password." }, { status: 401 });
  }
  if (!options?.allowPasswordChange && (await sessionMustChangePassword(request))) {
    return Response.json({ error: "Change the office password before opening the books." }, { status: 403 });
  }
  return null;
}
