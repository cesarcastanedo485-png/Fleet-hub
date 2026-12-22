import { requireOffice } from "@/lib/auth";
import { applySheet } from "@/lib/import-sheet";
import { guessMap, parseSheetUrl, parseTable, type SheetKind } from "@/lib/sheets";
import { readSheet } from "read-excel-file/node";

const KINDS: SheetKind[] = ["renters", "vehicles", "payments", "expenses"];

export async function POST(request: Request) {
  const denied = await requireOffice(request);
  if (denied) return denied;
  const form = await request.formData();
  const kind = String(form.get("kind") ?? "") as SheetKind;
  if (!KINDS.includes(kind)) return Response.json({ error: "Pick what this sheet contains." }, { status: 400 });
  const companyId = String(form.get("companyId") ?? "");
  const previewOnly = String(form.get("preview") ?? "") === "1";
  const mapRaw = String(form.get("map") ?? "");

  try {
    const table = await tableFrom(form);
    if (table.rows.length > 400) throw new Error("That sheet has more than 400 rows. Split it, then import again.");
    const map = mapRaw ? (JSON.parse(mapRaw) as Record<string, number>) : guessMap(table.headers, kind);
    if (previewOnly) {
      return Response.json({ headers: table.headers, rows: table.rows.slice(0, 8), map, rowCount: table.rows.length });
    }
    const result = await applySheet(kind, table, map, companyId);
    return Response.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not read that sheet.";
    return Response.json({ error: message }, { status: 400 });
  }
}

async function tableFrom(form: FormData) {
  const link = String(form.get("link") ?? "").trim();
  if (link) {
    const parsed = parseSheetUrl(link);
    if (!parsed) throw new Error("Paste a Google Sheets link.");
    const url = `https://docs.google.com/spreadsheets/d/${parsed.id}/export?format=csv&gid=${parsed.gid}`;
    const response = await fetch(url, { redirect: "follow" });
    if (!response.ok) {
      throw new Error("Google did not share that sheet. Set it to anyone with the link can view, or upload the file.");
    }
    const text = await response.text();
    if (text.length > 1_500_000) throw new Error("That sheet is too large. Split it, then import again.");
    if (text.includes("<html")) {
      throw new Error("That sheet is not public. Share it so anyone with the link can view, or download it and upload the file.");
    }
    return parseTable(text);
  }

  const file = form.get("file");
  if (!(file instanceof File)) throw new Error("Choose a spreadsheet file, or paste a Google Sheets link.");
  if (file.size > 8_000_000) throw new Error("That file is too large.");
  const name = file.name.toLowerCase();
  if (name.endsWith(".xlsx")) {
    const buffer = Buffer.from(await file.arrayBuffer());
    const rows = await readSheet(buffer);
    const text = rows
      .map((row) => row.map((cell) => csvCell(cell == null ? "" : String(cell))).join(","))
      .join("\n");
    if (text.length > 1_500_000) throw new Error("That sheet is too large. Split it, then import again.");
    return parseTable(text);
  }
  if (name.endsWith(".xls")) {
    throw new Error("Save the sheet as .xlsx or .csv, then upload it again.");
  }
  const text = await file.text();
  if (text.length > 1_500_000) throw new Error("That sheet is too large. Split it, then import again.");
  return parseTable(text);
}

function csvCell(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}
