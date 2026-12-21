import { sampleImportCsv } from "@followy/core";
import { vendorContext } from "@/lib/session";

/** Sample CSV for Bulk import: the exact columns the importer reads, with two demo customers. */
export async function GET() {
  const { db } = await vendorContext();
  const levels = await db.priorityLevel.findMany({ orderBy: [{ isDefault: "desc" }, { sortOrder: "asc" }], select: { name: true } });
  return new Response(sampleImportCsv(levels.map((l) => l.name)), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="followy-import-sample.csv"', "Cache-Control": "no-store" },
  });
}
