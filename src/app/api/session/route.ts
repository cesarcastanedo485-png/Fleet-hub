import { officePassword, sessionOk } from "@/lib/auth";

export async function GET(request: Request) {
  const gate = officePassword();
  return Response.json(
    {
      unlocked: await sessionOk(request),
      localFallback: gate.localFallback,
      passwordMissing: gate.missing,
    },
    { headers: { "cache-control": "private, no-store" } },
  );
}
