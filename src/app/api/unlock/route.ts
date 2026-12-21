import { createSession, officePassword, passwordsMatch, sameOriginWrite, sessionCookie } from "@/lib/auth";

export async function POST(request: Request) {
  if (!sameOriginWrite(request)) {
    return Response.json({ error: "This request was blocked." }, { status: 403 });
  }
  const gate = officePassword();
  if (gate.missing) {
    return Response.json(
      { error: "The office password has not been set yet. Add ADMIN_PASSWORD, then try again." },
      { status: 503 },
    );
  }
  const body = (await request.json().catch(() => null)) as { password?: string } | null;
  const password = body?.password ?? "";
  if (!passwordsMatch(password, gate.password)) {
    return Response.json({ error: "That password did not match." }, { status: 401 });
  }
  const token = await createSession();
  return Response.json(
    { ok: true },
    { headers: { "set-cookie": sessionCookie(token, request), "cache-control": "private, no-store" } },
  );
}
