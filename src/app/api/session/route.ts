import { officePasswordConfigured, sessionMustChangePassword, sessionOk } from "@/lib/auth";

export async function GET(request: Request) {
  const unlocked = await sessionOk(request);
  return Response.json(
    {
      unlocked,
      passwordMissing: !(await officePasswordConfigured()),
      mustChangePassword: unlocked ? await sessionMustChangePassword(request) : false,
    },
    { headers: { "cache-control": "private, no-store" } },
  );
}
