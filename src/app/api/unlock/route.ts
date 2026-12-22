import {
  clearFailedUnlocks,
  clientKey,
  pauseAfterFailure,
  recordFailedUnlock,
  unlockBlocked,
} from "@/lib/unlock-limit";
import { createSession, officePassword, passwordsMatch, sameOriginWrite, sessionCookie } from "@/lib/auth";

export async function POST(request: Request) {
  if (!sameOriginWrite(request)) {
    return Response.json({ error: "This request was blocked." }, { status: 403 });
  }
  const gate = await officePassword();
  if (gate.missing) {
    return Response.json(
      { error: "The office password has not been set yet. Add ADMIN_PASSWORD, then try again." },
      { status: 503 },
    );
  }
  const key = clientKey(request);
  if (await unlockBlocked(key)) {
    return Response.json(
      { error: "Too many password tries. Wait 15 minutes, then try again." },
      { status: 429 },
    );
  }
  const raw = await request.text();
  if (raw.length > 2000) {
    await recordFailedUnlock(key);
    await pauseAfterFailure();
    return Response.json({ error: "That password did not match." }, { status: 401 });
  }
  const body = (() => {
    try {
      return JSON.parse(raw) as { password?: string };
    } catch {
      return null;
    }
  })();
  const password = typeof body?.password === "string" ? body.password : "";
  if (password.length > 200 || !passwordsMatch(password, gate.password)) {
    await recordFailedUnlock(key);
    await pauseAfterFailure();
    return Response.json({ error: "That password did not match." }, { status: 401 });
  }
  await clearFailedUnlocks(key);
  const token = await createSession();
  return Response.json(
    { ok: true },
    { headers: { "set-cookie": sessionCookie(token, request), "cache-control": "private, no-store" } },
  );
}
