import { requireOffice } from "@/lib/auth";
import { readDocument } from "@/lib/books";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = await requireOffice(request);
  if (denied) return denied;
  const { id } = await context.params;
  const doc = await readDocument(id);
  if (!doc) return Response.json({ error: "File not found." }, { status: 404 });
  const bytes = Buffer.from(doc.contentBase64, "base64");
  return new Response(bytes, {
    headers: {
      "content-type": doc.mime || "application/octet-stream",
      "content-disposition": `inline; filename="${doc.name.replace(/"/g, "")}"`,
      "cache-control": "private, no-store",
    },
  });
}
