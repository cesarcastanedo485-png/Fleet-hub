import { officePasswordConfigured, officePasswordIsShort, sessionOk } from "@/lib/auth";

export async function GET(request: Request) {
  const unlocked = await sessionOk(request);
  return Response.json(
    {
      unlocked,
      passwordMissing: !(await officePasswordConfigured()),
      passwordShort: unlocked ? await officePasswordIsShort() : false,
    },
    { headers: { "cache-control": "private, no-store" } },
  );
}
