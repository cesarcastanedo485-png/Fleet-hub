import { requireOffice } from "@/lib/auth";
import { loadBooks } from "@/lib/books";

export async function GET(request: Request) {
  const denied = await requireOffice(request);
  if (denied) return denied;
  const books = await loadBooks();
  return Response.json(books, { headers: { "cache-control": "private, no-store" } });
}
