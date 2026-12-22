import { clearSessionCookie, dropSession, sameOriginWrite } from "@/lib/auth";

export async function POST(request: Request) {
  if (!sameOriginWrite(request)) {
    return Response.json({ error: "This request was blocked." }, { status: 403 });
  }
  await dropSession(request);
  return Response.json({ ok: true }, { headers: { "set-cookie": clearSessionCookie(request) } });
}
