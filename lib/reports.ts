import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { addDays, fmtThaiDate, parseISODate, TH_MONTHS, todayISO } from "./dates";

export interface Col {
  key: string;
  label: string;
  num?: boolean;
  sign?: boolean;
}
export interface Table {
  title: string;
  columns: Col[];
  rows: Record<string, string | number | null>[];
  totals?: Record<string, string | number | null>;
}
export type Params = Record<string, string | undefined>;

const sum = (rows: Record<string, unknown>[], k: string) => rows.reduce((a, r) => a + (Number(r[k]) || 0), 0);
const monthTh = (d: Date) => `${TH_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear() + 543}`;

function range(p: Params) {
  const from = parseISODate(p.from) ?? parseISODate(todayISO().slice(0, 8) + "01")!;
  const to = parseISODate(p.to) ?? parseISODate(todayISO())!;
  return { from, to, toExcl: addDays(to, 1) };
}

function baseWhere(p: Params): Prisma.SubstitutionWhereInput {
  const { from, toExcl } = range(p);
  const w: Prisma.SubstitutionWhereInput = { workDate: { gte: from, lt: toExcl } };
  if (p.company) w.customer = { company: { code: p.company } };
  if (p.customerId) w.customerId = Number(p.customerId);
  if (p.subId) w.subId = Number(p.subId);
  if (p.empId) w.absentEmpId = Number(p.empId);
  if (p.status) w.claimStatus = p.status;
  if (p.group) w.leaveType = { group: p.group };
  if (p.jobId) w.jobId = { contains: p.jobId.trim() };
  return w;
}

const include = { customer: { include: { company: true } }, tor: true, absentEmp: true, sub: true, leaveType: true, voucher: { include: { batch: true } } } as const;

/** คอลัมน์ตามรายงานสรุปค่าแทนงานเดิม */
const SUMMARY_COLS: Col[] = [
  { key: "month", label: "เดือน" },
  { key: "customer", label: "ลูกค้า" },
  { key: "date", label: "วันที่แทนงาน" },
  { key: "jobId", label: "JOB_id" },
  { key: "sub", label: "ชื่อผู้แทนงาน" },
  { key: "wage", label: "ค่าแทนงาน", num: true },
  { key: "travel", label: "ค่าเดินทาง", num: true },
  { key: "absent", label: "ชื่อผู้ลา" },
  { key: "leave", label: "ประเภทการลา" },
  { key: "deduct", label: "หักค่าแรง", num: true },
  { key: "penalty", label: "หักค่าปรับ", num: true },
  { key: "custPenalty", label: "ลูกค้าปรับ", num: true },
  { key: "diff", label: "ส่วนต่าง", num: true, sign: true },
  { key: "status", label: "สถานะการเบิก" },
  { key: "remark", label: "หมายเหตุ" },
];

type Sub = Prisma.SubstitutionGetPayload<{ include: typeof include }>;
function summaryRow(r: Sub) {
  return {
    month: monthTh(r.workDate),
    customer: r.tor.rowLabel,
    date: fmtThaiDate(r.workDate),
    jobId: r.jobId,
    sub: r.sub?.name ?? "ขาดส่ง",
    wage: r.subWage,
    travel: r.travelCost,
    absent: r.absentEmp?.nameTh ?? "",
    leave: r.leaveType.name,
    deduct: r.wageDeduct,
    penalty: r.contractPenalty + r.otherPenalty,
    custPenalty: r.customerPenalty,
    diff: r.costDiff,
    status: r.claimStatus + (r.claimedDate ? ` ${fmtThaiDate(r.claimedDate)}` : ""),
    remark: r.remark ?? "",
  };
}
function totalsOf(rows: Record<string, unknown>[], keys: string[], label = "รวม", labelKey = "month") {
  const t: Record<string, string | number | null> = { [labelKey]: label };
  for (const k of keys) t[k] = sum(rows, k);
  return t;
}

/** ค้นหารายการ / ประวัติการเบิก */
export async function searchEntries(p: Params): Promise<Table> {
  const rows = await prisma.substitution.findMany({ where: baseWhere(p), include, orderBy: [{ workDate: "asc" }, { jobId: "asc" }], take: 5000 });
  const out = rows.map((r) => ({
    ...summaryRow(r),
    batch: r.voucher ? `${r.voucher.batch.batchNo} / ${r.voucher.voucherNo}` : "",
  }));
  return {
    title: "รายการทดแทนงาน",
    columns: [...SUMMARY_COLS, { key: "batch", label: "รอบเบิก / ใบเบิก" }],
    rows: out,
    totals: totalsOf(out, ["wage", "travel", "deduct", "penalty", "custPenalty", "diff"]),
  };
}

/** 3. รายงานการส่งพนักงานทดแทนประจำวัน */
export async function dailyReport(p: Params): Promise<Table> {
  const d = parseISODate(p.date) ?? parseISODate(todayISO())!;
  const where: Prisma.SubstitutionWhereInput = { workDate: d };
  if (p.company) where.customer = { company: { code: p.company } };
  if (p.customerId) where.customerId = Number(p.customerId);
  const rows = await prisma.substitution.findMany({ where, include, orderBy: [{ customerId: "asc" }, { jobId: "asc" }] });
  return {
    title: `รายงานการส่ง พนง.ทดแทนประจำวันที่ ${fmtThaiDate(d)}`,
    columns: [
      { key: "month", label: "เดือน" },
      { key: "customer", label: "ลูกค้า" },
      { key: "date", label: "วันที่แทนงาน" },
      { key: "sub", label: "ชื่อผู้แทนงาน" },
      { key: "absent", label: "ชื่อผู้ลา" },
      { key: "leave", label: "ประเภทการลา" },
      { key: "subType", label: "ประเภทพนง.ทดแทน" },
      { key: "company", label: "สังกัด" },
    ],
    rows: rows.map((r) => ({
      month: monthTh(r.workDate),
      customer: r.tor.rowLabel,
      date: fmtThaiDate(r.workDate),
      sub: r.sub?.name ?? "ขาดส่ง",
      absent: r.absentEmp?.nameTh ?? "",
      leave: r.leaveType.name,
      subType: r.sub?.type ?? "",
      company: r.customer.company.code,
    })),
  };
}

/** 5. รายงานการทำงานรายบุคคล (ผู้แทน หรือพนักงานประจำ) */
export async function personReport(p: Params): Promise<Table> {
  if (!p.subId && !p.empId) return { title: "เลือกผู้แทนหรือพนักงานประจำ", columns: [], rows: [] };
  const rows = await prisma.substitution.findMany({ where: baseWhere(p), include, orderBy: [{ workDate: "asc" }] });
  const out = rows.map((r) => ({
    date: fmtThaiDate(r.workDate),
    jobId: r.jobId,
    customer: r.tor.rowLabel,
    absent: r.absentEmp?.nameTh ?? "",
    sub: r.sub?.name ?? "ขาดส่ง",
    leave: r.leaveType.name,
    wage: r.subWage,
    travel: r.travelCost,
    deduct: r.wageDeduct,
    penalty: r.contractPenalty + r.otherPenalty,
    status: r.claimStatus,
  }));
  const who = p.subId
    ? (await prisma.substitute.findUnique({ where: { id: Number(p.subId) } }))?.name
    : (await prisma.employee.findUnique({ where: { id: Number(p.empId) } }))?.nameTh;
  const t = totalsOf(out, ["wage", "travel", "deduct", "penalty"], `รวม ${out.length} วัน`, "date");
  return {
    title: `รายงานรายบุคคล: ${who ?? ""}`,
    columns: [
      { key: "date", label: "วันที่" },
      { key: "jobId", label: "JOB_id" },
      { key: "customer", label: "หน่วยงาน" },
      { key: "absent", label: "แทนใคร / ผู้ลา" },
      { key: "sub", label: "ผู้แทน" },
      { key: "leave", label: "ประเภทการลา" },
      { key: "wage", label: "ค่าจ้าง", num: true },
      { key: "travel", label: "ค่าเดินทาง", num: true },
      { key: "deduct", label: "ถูกหักค่าแรง", num: true },
      { key: "penalty", label: "ถูกหักค่าปรับ", num: true },
      { key: "status", label: "สถานะเบิก" },
    ],
    rows: out,
    totals: t,
  };
}

/** 6. รายงานต้นทุนส่วนต่าง แยกหน่วยงาน × กลุ่มการลา */
export async function costReport(p: Params): Promise<Table> {
  const rows = await prisma.substitution.findMany({ where: baseWhere(p), include });
  const map = new Map<string, Record<string, string | number>>();
  for (const r of rows) {
    const k = `${r.tor.rowLabel}|${r.leaveType.group}`;
    const m = map.get(k) ?? { customer: r.tor.rowLabel, group: r.leaveType.group, count: 0, sb: 0, deduct: 0, penalty: 0, paid: 0, custPenalty: 0, diff: 0 };
    m.count = (m.count as number) + 1;
    m.sb = (m.sb as number) + (r.subId ? 1 : 0);
    m.deduct = (m.deduct as number) + r.wageDeduct;
    m.penalty = (m.penalty as number) + r.contractPenalty + r.otherPenalty;
    m.paid = (m.paid as number) + r.subWage + r.travelCost;
    m.custPenalty = (m.custPenalty as number) + r.customerPenalty;
    m.diff = (m.diff as number) + r.costDiff;
    map.set(k, m);
  }
  const out = [...map.values()].sort((a, b) => String(a.customer).localeCompare(String(b.customer), "th") || String(a.group).localeCompare(String(b.group)));
  const { from, to } = range(p);
  return {
    title: `ต้นทุนส่วนต่าง ${fmtThaiDate(from)} – ${fmtThaiDate(to)}`,
    columns: [
      { key: "customer", label: "หน่วยงาน" },
      { key: "group", label: "กลุ่มการลา" },
      { key: "count", label: "รายการ", num: true },
      { key: "sb", label: "มีคนแทน", num: true },
      { key: "deduct", label: "หักค่าแรง", num: true },
      { key: "penalty", label: "หักค่าปรับ", num: true },
      { key: "paid", label: "จ่ายผู้แทน", num: true },
      { key: "custPenalty", label: "ลูกค้าปรับ", num: true },
      { key: "diff", label: "ส่วนต่าง", num: true, sign: true },
    ],
    rows: out,
    totals: totalsOf(out, ["count", "sb", "deduct", "penalty", "paid", "custPenalty", "diff"], "รวม", "customer"),
  };
}

/** 7. เทียบค่าแทนงานกับเงินเดือน (กลุ่ม C) ต่ออัตรา */
export async function groupCReport(p: Params): Promise<Table> {
  const rows = await prisma.substitution.findMany({ where: { ...baseWhere(p), leaveType: { group: "C" } }, include, orderBy: { workDate: "asc" } });
  const map = new Map<string, Record<string, string | number>>();
  for (const r of rows) {
    const who = r.absentEmp?.nameTh ?? "(ไม่มีผู้ครอง)";
    const k = `${r.torId}|${r.absentEmpId ?? "-"}|${r.leaveCode}`;
    const m = map.get(k) ?? { customer: r.tor.rowLabel, who, leave: r.leaveType.name, days: 0, salary: r.salarySnapshot, salaryDays: 0, paid: 0, diff: 0 };
    m.days = (m.days as number) + 1;
    m.salaryDays = (m.salaryDays as number) + Math.round(r.salarySnapshot / 30);
    m.paid = (m.paid as number) + r.subWage + r.travelCost;
    m.diff = (m.diff as number) + r.costDiff;
    map.set(k, m);
  }
  const out = [...map.values()].map((m) => ({ ...m, result: (m.diff as number) < 0 ? "แพงกว่า" : "ถูกกว่า" }));
  return {
    title: "เทียบค่าแทนงานกับเงินเดือน (กลุ่ม C)",
    columns: [
      { key: "customer", label: "หน่วยงาน" },
      { key: "who", label: "อัตรา / ผู้ครองเดิม" },
      { key: "leave", label: "ประเภท" },
      { key: "days", label: "จำนวนวัน", num: true },
      { key: "salary", label: "เงินเดือนอัตรา", num: true },
      { key: "salaryDays", label: "เงินเดือนตามวัน", num: true },
      { key: "paid", label: "ค่าแทนงานรวม", num: true },
      { key: "diff", label: "ผลต่าง", num: true, sign: true },
      { key: "result", label: "ผล" },
    ],
    rows: out,
    totals: totalsOf(out, ["days", "salaryDays", "paid", "diff"], "รวม", "customer"),
  };
}

/** 2. สรุปรายการเบิกประจำรอบ */
export async function batchSummary(p: Params): Promise<Table> {
  const batch = await prisma.claimBatch.findUnique({ where: { id: Number(p.batchId) } });
  if (!batch) return { title: "ไม่พบรอบเบิก", columns: [], rows: [] };
  const rows = await prisma.substitution.findMany({
    where: { voucher: { batchId: batch.id } },
    include,
    orderBy: [{ customerId: "asc" }, { workDate: "asc" }],
  });
  const out: Record<string, string | number | null>[] = [];
  let current = "";
  let group: Record<string, string | number | null>[] = [];
  const flush = () => {
    if (!group.length) return;
    out.push(totalsOf(group, ["wage", "travel", "deduct", "penalty", "custPenalty", "diff"], `รวม ${current}`));
    group = [];
  };
  for (const r of rows) {
    const s = summaryRow(r);
    if (s.customer !== current) {
      flush();
      current = s.customer;
    }
    group.push(s);
    out.push(s);
  }
  flush();
  const all = rows.map(summaryRow);
  return {
    title: `สรุปรายการเบิก รอบ ${batch.batchNo}`,
    columns: SUMMARY_COLS.filter((c) => c.key !== "status").concat({ key: "status", label: "สถานะการเบิก" }),
    rows: out,
    totals: totalsOf(all, ["wage", "travel", "deduct", "penalty", "custPenalty", "diff"], "รวมทั้งรอบ"),
  };
}

export const REPORTS: Record<string, (p: Params) => Promise<Table>> = {
  search: searchEntries,
  daily: dailyReport,
  person: personReport,
  cost: costReport,
  "group-c": groupCReport,
  batch: batchSummary,
};
