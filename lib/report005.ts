import ExcelJS from "exceljs";
import { prisma } from "./db";
import { deferredCounts } from "./positions";
import { fmtThaiMonth, monthRange, parseISODate, todayISO } from "./dates";

export const REPORT_GROUPS = ["ธุรการ", "พขร."] as const;

export interface Day005 {
  present: number; // เข้าจริง
  sb: number; // แทน
  absent: number; // ขาด
}

export interface Row005 {
  seq: number;
  torId: number;
  label: string;
  position: string;
  tor: number;
  base: number; // TOR − ชะลอการจ้าง
  days: (Day005 | null)[]; // index 0 = วันที่ 1; null = ยังไม่ถึงวัน / ไม่มีในเดือน
}

export interface Sheet005 {
  companyCode: string;
  title: string;
  rows: Row005[];
}

/** สูตรหลักของ 005 ต่อแถว TOR ต่อวัน */
export function day005(base: number, entries: number, withSub: number): Day005 {
  return { present: base - entries, sb: withSub, absent: entries - withSub };
}

export async function build005(ym: string, reportGroup: string): Promise<Sheet005[]> {
  const { start, end, year, month, days } = monthRange(ym);
  const today = parseISODate(todayISO())!;
  const companies = await prisma.company.findMany({ orderBy: { id: "asc" } }); // SPE ก่อน PNC ตามไฟล์เดิม
  const deferred = await deferredCounts(prisma);

  const entries = await prisma.substitution.groupBy({
    by: ["torId", "workDate"],
    where: { workDate: { gte: start, lt: end }, tor: { reportGroup } },
    _count: { _all: true, subId: true },
  });
  const key = (torId: number, d: Date) => `${torId}|${d.getUTCDate()}`;
  const byKey = new Map(entries.map((e) => [key(e.torId, e.workDate), e._count]));

  const sheets: Sheet005[] = [];
  for (const c of companies) {
    const tors = await prisma.tor.findMany({
      where: { reportGroup, customer: { companyId: c.id, status: "ใช้งาน" } },
      orderBy: [{ reportSeq: "asc" }, { id: "asc" }],
    });
    const rows: Row005[] = tors.map((t, i) => {
      const base = t.torCount - (deferred.get(t.id) ?? 0);
      const ds: (Day005 | null)[] = [];
      for (let d = 1; d <= 31; d++) {
        const date = new Date(Date.UTC(year, month - 1, d));
        if (d > days || date > today) {
          ds.push(null);
          continue;
        }
        const cnt = byKey.get(`${t.id}|${d}`);
        ds.push(day005(base, cnt?._all ?? 0, cnt?.subId ?? 0));
      }
      return { seq: i + 1, torId: t.id, label: t.rowLabel, position: reportGroup, tor: t.torCount, base, days: ds };
    });
    const companyName = c.name005 || c.nameTh;
    sheets.push({
      companyCode: c.code,
      title: `${companyName}  รายงานการส่งพนักงานเข้าปฏิบัติงานและการส่งพนักงานทดแทน ประจำเดือน ${fmtThaiMonth(year, month)}`,
      rows,
    });
  }
  return sheets;
}

function colName(n: number): string {
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** Excel โครงเดียวกับไฟล์ 005 เดิม: A ที่ | B หน่วยงาน | C ตำแหน่ง | D TOR | E..CS วันละ 3 ช่อง | CT..CZ TOTAL */
export async function excel005(sheets: Sheet005[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const thin = { style: "thin" as const };
  const border = { top: thin, left: thin, bottom: thin, right: thin };
  const firstDay = 5; // E
  const totalCol = firstDay + 31 * 3; // CT = 98
  const lastCol = totalCol + 6; // CZ

  for (const sh of sheets) {
    const ws = wb.addWorksheet(sh.companyCode, { views: [{ state: "frozen", xSplit: 4, ySplit: 4 }] });
    ws.getCell("A1").value = sh.title;
    ws.getCell("A1").font = { bold: true, size: 14 };

    ws.mergeCells(2, 1, 4, 1);
    ws.getCell(2, 1).value = "ที่";
    ws.mergeCells(2, 2, 4, 2);
    ws.getCell(2, 2).value = "หน่วยงาน";
    ws.mergeCells(2, 3, 4, 3);
    ws.getCell(2, 3).value = "ตำแหน่ง";
    ws.mergeCells(2, 4, 4, 4);
    ws.getCell(2, 4).value = "TOR";
    for (let d = 1; d <= 31; d++) {
      const c = firstDay + (d - 1) * 3;
      ws.mergeCells(2, c, 3, c + 2);
      ws.getCell(2, c).value = d;
      ws.getCell(4, c).value = "เข้าจริง";
      ws.getCell(4, c + 1).value = "แทน";
      ws.getCell(4, c + 2).value = "ขาด";
    }
    ws.mergeCells(2, totalCol, 2, lastCol);
    ws.getCell(2, totalCol).value = "TOTAL";
    ws.mergeCells(3, totalCol, 3, totalCol + 3);
    ws.getCell(3, totalCol).value = "จำนวนพนักงาน";
    ["TOR", "เข้าจริง", "SB", "ขาด"].forEach((t, i) => (ws.getCell(4, totalCol + i).value = t));
    ["ปฏิบัติงาน%", "ขาดงาน%", "แทนงาน %"].forEach((t, i) => {
      ws.mergeCells(3, totalCol + 4 + i, 4, totalCol + 4 + i);
      ws.getCell(3, totalCol + 4 + i).value = t;
    });

    const dayRange = `$${colName(firstDay)}$4:$${colName(totalCol - 1)}$4`;
    let r = 5;
    for (const row of sh.rows) {
      ws.getCell(r, 1).value = row.seq;
      ws.getCell(r, 2).value = row.label;
      ws.getCell(r, 3).value = row.position;
      ws.getCell(r, 4).value = row.tor;
      row.days.forEach((d, i) => {
        if (!d) return;
        const c = firstDay + i * 3;
        ws.getCell(r, c).value = d.present;
        ws.getCell(r, c + 1).value = d.sb;
        ws.getCell(r, c + 2).value = d.absent;
      });
      const span = `${colName(firstDay)}${r}:${colName(totalCol - 1)}${r}`;
      const [U, V, W] = [colName(totalCol + 1), colName(totalCol + 2), colName(totalCol + 3)];
      ws.getCell(r, totalCol).value = { formula: `D${r}` };
      ws.getCell(r, totalCol + 1).value = { formula: `SUMIF(${dayRange},"เข้าจริง",${span})` };
      ws.getCell(r, totalCol + 2).value = { formula: `SUMIF(${dayRange},"แทน",${span})` };
      ws.getCell(r, totalCol + 3).value = { formula: `SUMIF(${dayRange},"ขาด",${span})` };
      const sum = `(${U}${r}+${V}${r}+${W}${r})`;
      ws.getCell(r, totalCol + 4).value = { formula: `IFERROR(${U}${r}/${sum},"")` };
      ws.getCell(r, totalCol + 5).value = { formula: `IFERROR(${W}${r}/${sum},"")` };
      ws.getCell(r, totalCol + 6).value = { formula: `IFERROR(${V}${r}/${sum},"")` };
      r++;
    }
    // แถว TOTAL
    const first = 5;
    const last = r - 1;
    ws.getCell(r, 2).value = "TOTAL";
    if (last >= first) {
      for (let c = 4; c <= totalCol + 3; c++) {
        const L = colName(c);
        ws.getCell(r, c).value = { formula: `SUM(${L}${first}:${L}${last})` };
      }
      const [U, V, W] = [colName(totalCol + 1), colName(totalCol + 2), colName(totalCol + 3)];
      const sum = `(${U}${r}+${V}${r}+${W}${r})`;
      ws.getCell(r, totalCol + 4).value = { formula: `IFERROR(${U}${r}/${sum},"")` };
      ws.getCell(r, totalCol + 5).value = { formula: `IFERROR(${W}${r}/${sum},"")` };
      ws.getCell(r, totalCol + 6).value = { formula: `IFERROR(${V}${r}/${sum},"")` };
    }

    for (let rr = 2; rr <= r; rr++) {
      for (let c = 1; c <= lastCol; c++) {
        const cell = ws.getCell(rr, c);
        cell.border = border;
        if (rr <= 4) {
          cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
          cell.font = { bold: true };
        }
        if (rr > 4 && c >= totalCol + 4) cell.numFmt = "0.00%";
        if (rr === r) cell.font = { bold: true };
      }
    }
    ws.getColumn(1).width = 5;
    ws.getColumn(2).width = 34;
    ws.getColumn(3).width = 9;
    ws.getColumn(4).width = 7;
    for (let c = firstDay; c < totalCol; c++) ws.getColumn(c).width = 5;
    for (let c = totalCol; c <= lastCol; c++) ws.getColumn(c).width = 10;
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
