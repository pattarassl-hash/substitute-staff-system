import ExcelJS from "exceljs";
import { prisma } from "./db";
import { parseExcelDate, toISODate, parseISODate, todayISO } from "./dates";
import { holdsPosition, syncTorPositions } from "./positions";

// คอลัมน์ของไฟล์ "ฐานข้อมูลหน่วยงานและพนักงาน.xlsx"
export const COLUMNS = {
  company: "สังกัด",
  code: "รหัสพนักงาน",
  nameTh: "ชื่อ-นามสกุล (ไทย มีคำนำหน้า)",
  nameEn: "Name (English with title)",
  positionTh: "ตำแหน่ง (ไทย)",
  positionEn: "Position (English)",
  unitTh: "หน่วยงานที่ประจำ (ไทย)",
  unitEn: "Work unit (English)",
  startDate: "วันเริ่มงาน",
  salary: "เงินเดือน",
  contractText: "ระยะสัญญาการจ้างงาน",
  penalty: "ค่าปรับ",
} as const;
type Field = keyof typeof COLUMNS;

export interface ImportRow {
  rowNo: number;
  company: string;
  code: string;
  nameTh: string;
  nameEn: string | null;
  positionTh: string;
  positionEn: string | null;
  unitTh: string;
  unitEn: string | null;
  startDate: string | null;
  salary: number;
  contractText: string | null;
  penalty: number;
}

export interface FieldDiff {
  field: string;
  label: string;
  old: string;
  new: string;
}

export interface ImportPreview {
  fileName: string;
  totalRows: number;
  errors: { rowNo: number; code: string; message: string }[];
  newRows: ImportRow[];
  changed: { row: ImportRow; diffs: FieldDiff[] }[];
  unchanged: number;
  newUnits: { company: string; unitTh: string; unitEn: string | null; penalty: number }[];
  newTors: { unitTh: string; positionTh: string; count: number }[];
  torCheck: { unitTh: string; positionTh: string; torCount: number | null; headcount: number; result: string }[];
  missingInFile: number;
}

const COMPARE: { field: Field; label: string }[] = [
  { field: "company", label: "สังกัด" },
  { field: "nameTh", label: "ชื่อ-นามสกุล" },
  { field: "nameEn", label: "Name" },
  { field: "positionTh", label: "ตำแหน่ง" },
  { field: "positionEn", label: "Position" },
  { field: "unitTh", label: "หน่วยงาน" },
  { field: "unitEn", label: "Work unit" },
  { field: "startDate", label: "วันเริ่มงาน" },
  { field: "salary", label: "เงินเดือน" },
  { field: "contractText", label: "ระยะสัญญา" },
  { field: "penalty", label: "ค่าปรับ" },
];

function cellText(v: ExcelJS.CellValue): string {
  if (v == null) return "";
  if (typeof v === "object") {
    if (v instanceof Date) return toISODate(v);
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("result" in v) return v.result == null ? "" : String(v.result);
    if ("text" in v) return String(v.text);
  }
  return String(v).trim();
}

function cellNumber(v: ExcelJS.CellValue): number | null {
  if (v == null || v === "") return null;
  const raw = typeof v === "object" && v && "result" in v ? v.result : v;
  const n = Number(String(raw).replace(/,/g, ""));
  return Number.isFinite(n) ? Math.round(n) : null;
}

/** ตำแหน่ง → ชุดรายงาน 005 */
export function reportGroupOf(positionTh: string): string {
  return /ขับ|พขร/.test(positionTh) ? "พขร." : "ธุรการ";
}

export async function parseEmployeeFile(buf: ArrayBuffer, fileName: string): Promise<{ rows: ImportRow[]; errors: ImportPreview["errors"] }> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error("ไม่พบชีตในไฟล์");

  // หาแถวหัวตารางที่มี "รหัสพนักงาน"
  let headerRow = 0;
  const colIdx: Partial<Record<Field, number>> = {};
  for (let r = 1; r <= Math.min(ws.rowCount, 10) && !headerRow; r++) {
    const row = ws.getRow(r);
    row.eachCell((cell, c) => {
      const t = cellText(cell.value).replace(/\s+/g, " ");
      for (const [f, label] of Object.entries(COLUMNS) as [Field, string][]) {
        if (t === label || (f === "contractText" && t.startsWith("ระยะสัญญา"))) colIdx[f] = c;
      }
    });
    if (colIdx.code) headerRow = r;
  }
  const missing = (Object.keys(COLUMNS) as Field[]).filter((f) => !colIdx[f]);
  if (!headerRow || missing.length) {
    throw new Error(`ไฟล์ ${fileName} ไม่มีคอลัมน์: ${missing.map((f) => COLUMNS[f]).join(", ")}`);
  }

  const rows: ImportRow[] = [];
  const errors: ImportPreview["errors"] = [];
  const seen = new Set<string>();
  for (let r = headerRow + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const get = (f: Field) => row.getCell(colIdx[f]!).value;
    const code = cellText(get("code"));
    const nameTh = cellText(get("nameTh"));
    if (!code && !nameTh) continue; // แถวว่าง
    const salary = cellNumber(get("salary"));
    const penalty = cellNumber(get("penalty"));
    const rec: ImportRow = {
      rowNo: r,
      company: cellText(get("company")).toUpperCase(),
      code,
      nameTh,
      nameEn: cellText(get("nameEn")) || null,
      positionTh: cellText(get("positionTh")),
      positionEn: cellText(get("positionEn")) || null,
      unitTh: cellText(get("unitTh")),
      unitEn: cellText(get("unitEn")) || null,
      startDate: toISODate(parseExcelDate(get("startDate"))) || null,
      salary: salary ?? 0,
      contractText: cellText(get("contractText")) || null,
      penalty: penalty ?? 0,
    };
    const problems: string[] = [];
    if (!code) problems.push("ไม่มีรหัสพนักงาน");
    if (!nameTh) problems.push("ไม่มีชื่อ");
    if (!rec.unitTh) problems.push("ไม่มีหน่วยงาน");
    if (!rec.positionTh) problems.push("ไม่มีตำแหน่ง");
    if (!salary || salary <= 0) problems.push("เงินเดือนว่างหรือไม่ถูกต้อง");
    if (penalty == null) problems.push("ค่าปรับว่าง (ข้ามแถวนี้)");
    if (code && seen.has(code)) problems.push("รหัสพนักงานซ้ำในไฟล์");
    if (problems.length) {
      errors.push({ rowNo: r, code, message: problems.join(", ") });
      continue;
    }
    seen.add(code);
    rows.push(rec);
  }
  return { rows, errors };
}

const norm = (v: unknown) => (v == null ? "" : String(v));

export async function buildPreview(rows: ImportRow[], parseErrors: ImportPreview["errors"], fileName: string): Promise<ImportPreview> {
  const today = parseISODate(todayISO())!;
  const companies = await prisma.company.findMany();
  const companyByCode = new Map(companies.map((c) => [c.code, c]));
  const customers = await prisma.customer.findMany({ include: { tors: true } });
  const customerByName = new Map(customers.map((c) => [c.name, c]));
  const existing = await prisma.employee.findMany();
  const empByCode = new Map(existing.map((e) => [e.code, e]));

  const errors = [...parseErrors];
  const newRows: ImportRow[] = [];
  const changed: ImportPreview["changed"] = [];
  let unchanged = 0;
  const newUnits = new Map<string, ImportPreview["newUnits"][number]>();
  const newTorCount = new Map<string, number>();

  const valid: ImportRow[] = [];
  for (const r of rows) {
    if (!companyByCode.has(r.company)) {
      errors.push({ rowNo: r.rowNo, code: r.code, message: `ไม่รู้จักสังกัด "${r.company}"` });
      continue;
    }
    const cust = customerByName.get(r.unitTh);
    if (cust && cust.status !== "ใช้งาน") {
      errors.push({ rowNo: r.rowNo, code: r.code, message: `หน่วยงานสถานะ ${cust.status} (ข้าม)` });
      continue;
    }
    if (!cust && !newUnits.has(r.unitTh)) {
      newUnits.set(r.unitTh, { company: r.company, unitTh: r.unitTh, unitEn: r.unitEn, penalty: r.penalty });
    }
    const hasTor = cust?.tors.some((t) => t.positionName === r.positionTh);
    if (!hasTor) {
      const k = `${r.unitTh}|${r.positionTh}`;
      newTorCount.set(k, (newTorCount.get(k) ?? 0) + 1);
    }
    valid.push(r);
  }

  // ตรวจจำนวนพนักงานเทียบ TOR หลัง Import (เฉพาะแถวใหม่และแถวที่ย้ายตำแหน่ง/หน่วยงาน)
  const headcount = new Map<string, number>();
  for (const e of existing) {
    if (!holdsPosition(e, today)) continue;
    const k = `${e.unitTh}|${e.positionTh}`;
    headcount.set(k, (headcount.get(k) ?? 0) + 1);
  }
  const fileByCode = new Map(valid.map((r) => [r.code, r]));
  for (const r of valid) {
    const old = empByCode.get(r.code);
    const k = `${r.unitTh}|${r.positionTh}`;
    if (!old) headcount.set(k, (headcount.get(k) ?? 0) + 1);
    else if (holdsPosition(old, today) && `${old.unitTh}|${old.positionTh}` !== k) {
      const ok = `${old.unitTh}|${old.positionTh}`;
      headcount.set(ok, (headcount.get(ok) ?? 1) - 1);
      headcount.set(k, (headcount.get(k) ?? 0) + 1);
    }
  }
  const torCheck: ImportPreview["torCheck"] = [];
  const overKeys = new Set<string>();
  const keys = new Set([...valid.map((r) => `${r.unitTh}|${r.positionTh}`)]);
  for (const k of keys) {
    const [unitTh, positionTh] = k.split("|");
    const tor = customerByName.get(unitTh)?.tors.find((t) => t.positionName === positionTh);
    const hc = headcount.get(k) ?? 0;
    let result: string;
    if (!tor) result = `แถว TOR ใหม่ ตั้ง TOR = ${hc} (แก้ภายหลังได้)`;
    else if (hc === tor.torCount) result = "ตรง TOR";
    else if (hc < tor.torCount) result = `น้อยกว่า TOR → ชะลอการจ้าง ${tor.torCount - hc} อัตรา`;
    else {
      result = `เกิน TOR ${hc - tor.torCount} คน → ไม่นำเข้าแถวใหม่ของกลุ่มนี้ ขอตรวจสอบข้อมูล`;
      overKeys.add(k);
    }
    torCheck.push({ unitTh, positionTh, torCount: tor?.torCount ?? null, headcount: hc, result });
  }

  for (const r of valid) {
    const old = empByCode.get(r.code);
    const k = `${r.unitTh}|${r.positionTh}`;
    if (!old) {
      if (overKeys.has(k)) {
        errors.push({ rowNo: r.rowNo, code: r.code, message: "จำนวนพนักงานเกิน TOR ของหน่วยงาน/ตำแหน่งนี้" });
        continue;
      }
      newRows.push(r);
      continue;
    }
    const oldRec: Record<string, unknown> = {
      company: companies.find((c) => c.id === old.companyId)?.code,
      nameTh: old.nameTh,
      nameEn: old.nameEn,
      positionTh: old.positionTh,
      positionEn: old.positionEn,
      unitTh: old.unitTh,
      unitEn: old.unitEn,
      startDate: toISODate(old.startDate) || null,
      salary: old.salary,
      contractText: old.contractText,
      penalty: old.penalty,
    };
    const diffs: FieldDiff[] = [];
    for (const { field, label } of COMPARE) {
      if (norm(oldRec[field]) !== norm(r[field])) diffs.push({ field, label, old: norm(oldRec[field]), new: norm(r[field]) });
    }
    if (diffs.length) changed.push({ row: r, diffs });
    else unchanged++;
  }

  const missingInFile = existing.filter((e) => !fileByCode.has(e.code) && e.status !== "ลาออก").length;

  return {
    fileName,
    totalRows: rows.length + parseErrors.length,
    errors: errors.sort((a, b) => a.rowNo - b.rowNo),
    newRows,
    changed,
    unchanged,
    newUnits: [...newUnits.values()],
    newTors: [...newTorCount.entries()].map(([k, count]) => {
      const [unitTh, positionTh] = k.split("|");
      return { unitTh, positionTh, count };
    }),
    torCheck,
    missingInFile,
  };
}

/** ยืนยันนำเข้า: เพิ่มพนักงานใหม่ทั้งหมด และแก้เฉพาะรหัสที่ผู้ใช้ติ๊กยืนยัน (ไม่ทับข้อมูลเดิมโดยอัตโนมัติ) */
export async function applyImport(preview: ImportPreview, approvedCodes: Set<string>) {
  const toUpdate = preview.changed.filter((c) => approvedCodes.has(c.row.code)).map((c) => c.row);
  const rows = [...preview.newRows, ...toUpdate];
  const touchedTors = new Set<number>();

  await prisma.$transaction(
    async (tx) => {
      const companies = await tx.company.findMany();
      const companyByCode = new Map(companies.map((c) => [c.code, c]));

      for (const u of preview.newUnits) {
        const company = companyByCode.get(u.company)!;
        await tx.customer.upsert({
          where: { name: u.unitTh },
          update: {},
          create: { companyId: company.id, name: u.unitTh, nameEn: u.unitEn, shortName: u.unitTh, penaltyPerDay: u.penalty },
        });
      }
      const customers = await tx.customer.findMany({ include: { tors: true } });
      const custByName = new Map(customers.map((c) => [c.name, c]));
      for (const t of preview.newTors) {
        const cust = custByName.get(t.unitTh)!;
        if (cust.tors.some((x) => x.positionName === t.positionTh)) continue;
        const created = await tx.tor.create({
          data: {
            customerId: cust.id,
            reportGroup: reportGroupOf(t.positionTh),
            positionName: t.positionTh,
            rowLabel: cust.shortName,
            torCount: t.count,
            salaryRate: 0,
            reportSeq: 999,
          },
        });
        cust.tors.push(created);
      }

      for (const r of rows) {
        const cust = custByName.get(r.unitTh)!;
        const tor = cust.tors.find((t) => t.positionName === r.positionTh)!;
        const data = {
          companyId: companyByCode.get(r.company)!.id,
          nameTh: r.nameTh,
          nameEn: r.nameEn,
          positionTh: r.positionTh,
          positionEn: r.positionEn,
          unitTh: r.unitTh,
          unitEn: r.unitEn,
          startDate: parseISODate(r.startDate),
          salary: r.salary,
          contractText: r.contractText,
          penalty: r.penalty,
          customerId: cust.id,
          torId: tor.id,
        };
        const old = await tx.employee.findUnique({ where: { code: r.code } });
        if (old?.torId) touchedTors.add(old.torId);
        await tx.employee.upsert({ where: { code: r.code }, update: data, create: { code: r.code, ...data } });
        touchedTors.add(tor.id);
      }
      for (const torId of touchedTors) await syncTorPositions(tx, torId);
    },
    { timeout: 120_000 },
  );
  return { inserted: preview.newRows.length, updated: toUpdate.length, skippedChanges: preview.changed.length - toUpdate.length };
}
