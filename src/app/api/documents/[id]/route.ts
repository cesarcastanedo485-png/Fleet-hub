import { requireOffice } from "@/lib/auth";
import { readDocument } from "@/lib/books";
import { documentHeaders, sniffMime } from "@/lib/files";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = await requireOffice(request);
  if (denied) return denied;
  const { id } = await context.params;
  const doc = await readDocument(id);
  if (!doc) return Response.json({ error: "File not found." }, { status: 404 });
  const bytes = Buffer.from(doc.contentBase64, "base64");
  const mime = sniffMime(bytes);
  return new Response(bytes, { headers: documentHeaders(doc.name, mime) });
}
