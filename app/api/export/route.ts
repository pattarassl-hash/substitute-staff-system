import ExcelJS from "exceljs";
import { NextRequest } from "next/server";
import { REPORTS } from "@/lib/reports";
import { currentUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  if (!(await currentUser())) return new Response("unauthorized", { status: 401 });
  const params = Object.fromEntries(req.nextUrl.searchParams.entries());
  const fn = REPORTS[params.report ?? ""];
  if (!fn) return new Response("ไม่รู้จักรายงาน", { status: 400 });
  const t = await fn(params);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("รายงาน");
  ws.addRow([t.title]).font = { bold: true, size: 14 };
  const head = ws.addRow(t.columns.map((c) => c.label));
  head.font = { bold: true };
  for (const r of t.rows) ws.addRow(t.columns.map((c) => r[c.key] ?? ""));
  if (t.totals) ws.addRow(t.columns.map((c) => t.totals![c.key] ?? "")).font = { bold: true };
  t.columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    col.width = c.num ? 12 : 22;
    if (c.num) col.numFmt = "#,##0";
  });
  const buf = await wb.xlsx.writeBuffer();
  const name = encodeURIComponent(`${t.title}.xlsx`);
  return new Response(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename*=UTF-8''${name}`,
    },
  });
}
