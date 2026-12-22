import { officePassword, sessionOk } from "@/lib/auth";

export async function GET(request: Request) {
  const gate = await officePassword();
  return Response.json(
    {
      unlocked: await sessionOk(request),
      localFallback: gate.localFallback,
      localPassword: gate.localFallback ? gate.password : "",
      passwordMissing: gate.missing,
    },
    { headers: { "cache-control": "private, no-store" } },
  );
}
