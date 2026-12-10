import "server-only";
import { prisma } from "./db";
import { calculate, initialClaimStatus, LOCKED_STATUSES, type LeaveGroup } from "./calc";
import { daysBetween, parseISODate } from "./dates";
import { deferredCounts, RESIGN_TO_VACANT_DAYS, syncTorPositions } from "./positions";

export interface EntryInput {
  id?: number;
  workDate: string;
  torId: number;
  absentEmpId: number | null;
  leaveCode: string;
  subId: number | null;
  subWage: number;
  travelCost: number;
  otherPenalty: number;
  remark: string | null;
}

/** ประเภทกลุ่ม C ที่ไม่ต้องมีผู้ลา */
export const NO_EMPLOYEE_CODES = ["VACANT", "NEW_POS"];

export async function loadFormData() {
  const [customers, employees, leaveTypes, substitutes] = await Promise.all([
    prisma.customer.findMany({
      where: { status: "ใช้งาน" },
      include: { tors: { orderBy: { reportSeq: "asc" } }, company: true },
      orderBy: { shortName: "asc" },
    }),
    prisma.employee.findMany({
      select: { id: true, code: true, nameTh: true, torId: true, salary: true, penalty: true, status: true, resignDate: true },
      orderBy: { nameTh: "asc" },
    }),
    prisma.leaveType.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.substitute.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);
  return {
    customers: customers.map((c) => ({
      id: c.id,
      name: c.shortName,
      company: c.company.code,
      penalty: c.penaltyPerDay,
      tors: c.tors.map((t) => ({ id: t.id, label: `${t.positionName} (TOR ${t.torCount})`, salaryRate: t.salaryRate })),
    })),
    employees: employees.map((e) => ({ ...e, resignDate: e.resignDate?.toISOString().slice(0, 10) ?? null })),
    leaveTypes: leaveTypes.map((l) => ({ code: l.code, name: l.name, group: l.group as LeaveGroup })),
    substitutes: substitutes.map((s) => ({ id: s.id, code: s.code, name: s.name, type: s.type, defaultWage: s.defaultWage, defaultTravel: s.defaultTravel })),
  };
}
export type FormData_ = Awaited<ReturnType<typeof loadFormData>>;

async function nextJobId(workDate: Date): Promise<string> {
  const y = String(workDate.getUTCFullYear() + 543).slice(2);
  const m = String(workDate.getUTCMonth() + 1).padStart(2, "0");
  const d = String(workDate.getUTCDate()).padStart(2, "0");
  const prefix = `J${y}${m}${d}-`;
  const last = await prisma.substitution.findFirst({ where: { jobId: { startsWith: prefix } }, orderBy: { jobId: "desc" } });
  const n = last ? Number(last.jobId.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(n).padStart(3, "0")}`;
}

export async function saveEntry(input: EntryInput, user: string): Promise<{ error?: string; jobId?: string; notice?: string }> {
  const workDate = parseISODate(input.workDate);
  if (!workDate) return { error: "วันที่ไม่ถูกต้อง" };
  const tor = await prisma.tor.findUnique({ where: { id: input.torId }, include: { customer: true } });
  if (!tor) return { error: "กรุณาเลือกหน่วยงานและตำแหน่ง" };
  let leave = await prisma.leaveType.findUnique({ where: { code: input.leaveCode } });
  if (!leave) return { error: "กรุณาเลือกประเภทการลา" };

  const existing = input.id ? await prisma.substitution.findUnique({ where: { id: input.id } }) : null;
  if (input.id && !existing) return { error: "ไม่พบรายการ" };
  if (existing && LOCKED_STATUSES.includes(existing.claimStatus)) {
    return { error: `รายการ ${existing.jobId} ${existing.claimStatus} แก้ไขไม่ได้ ต้องยกเลิกรอบเบิกก่อน` };
  }

  let notice: string | undefined;
  let absentEmpId = input.absentEmpId;
  let remark = input.remark;
  let emp = absentEmpId ? await prisma.employee.findUnique({ where: { id: absentEmpId } }) : null;

  if (emp && emp.torId !== tor.id) return { error: "ผู้ลาไม่ได้อยู่ในหน่วยงาน/ตำแหน่งที่เลือก" };

  // ลาออกครบ 30 วัน → ตำแหน่งว่าง
  if (leave.code === "RESIGN" && emp) {
    const resignDate = emp.resignDate ?? workDate;
    if (!emp.resignDate || emp.status !== "ลาออก") {
      emp = await prisma.employee.update({ where: { id: emp.id }, data: { status: "ลาออก", resignDate } });
      notice = `บันทึกวันลาออกของ ${emp.nameTh} เป็นวันที่ ${input.workDate}`;
    }
    if (daysBetween(resignDate, workDate) >= RESIGN_TO_VACANT_DAYS) {
      leave = (await prisma.leaveType.findUnique({ where: { code: "VACANT" } }))!;
      remark = [remark, `ลาออกครบ ${RESIGN_TO_VACANT_DAYS} วัน (${emp.nameTh}) เปลี่ยนเป็นตำแหน่งว่าง`].filter(Boolean).join(" · ");
      absentEmpId = null;
      notice = "ลาออกครบ 30 วันแล้ว ระบบบันทึกเป็น ตำแหน่งว่าง";
    }
  }

  const group = leave.group as LeaveGroup;
  if (!absentEmpId && !NO_EMPLOYEE_CODES.includes(leave.code)) return { error: `ประเภท ${leave.name} ต้องเลือกผู้ลา` };
  if (group === "B3" && !(input.otherPenalty > 0)) return { error: "กลุ่ม B3 ต้องกรอกค่าปรับอื่นๆ" };

  const others = { workDate, NOT: input.id ? { id: input.id } : undefined };
  if (input.subId) {
    const dup = await prisma.substitution.findFirst({ where: { ...others, subId: input.subId }, include: { customer: true } });
    if (dup) return { error: `ผู้แทนคนนี้ไปแทนที่ ${dup.customer.shortName} แล้วในวันนี้ (${dup.jobId}) 1 คนแทนได้ 1 ตำแหน่งต่อวัน` };
  }
  if (absentEmpId) {
    const dup = await prisma.substitution.findFirst({ where: { ...others, absentEmpId } });
    if (dup) return { error: `ผู้ลาคนนี้มีรายการในวันนี้แล้ว (${dup.jobId})` };
  }
  const deferred = (await deferredCounts(prisma)).get(tor.id) ?? 0;
  const base = tor.torCount - deferred;
  const count = await prisma.substitution.count({ where: { ...others, torId: tor.id } });
  if (count + 1 > base) return { error: `รายการของ ${tor.rowLabel} วันนี้เกินจำนวนอัตราที่จ้างจริง (${base})` };

  const hasSub = !!input.subId;
  const c = calculate({
    group,
    employeeSalary: emp && absentEmpId ? emp.salary : null,
    torSalaryRate: tor.salaryRate,
    employeePenalty: emp && absentEmpId ? emp.penalty : null,
    customerPenaltyPerDay: tor.customer.penaltyPerDay,
    hasSubstitute: hasSub,
    subWage: input.subWage,
    travelCost: input.travelCost,
    otherPenalty: input.otherPenalty,
  });
  const subWage = hasSub ? Math.round(input.subWage || 0) : 0;
  const travelCost = hasSub ? Math.round(input.travelCost || 0) : 0;

  const data = {
    workDate,
    customerId: tor.customerId,
    torId: tor.id,
    absentEmpId,
    leaveCode: leave.code,
    subId: input.subId,
    subWage,
    travelCost,
    salarySnapshot: c.salarySnapshot,
    wageDeduct: c.wageDeduct,
    contractPenalty: c.contractPenalty,
    otherPenalty: c.otherPenalty,
    customerPenalty: c.customerPenalty,
    costDiff: c.costDiff,
    remark,
  };

  if (existing) {
    const claimStatus =
      existing.claimStatus === "ไม่ต้องเบิก" || existing.claimStatus === "ยังไม่เบิก"
        ? initialClaimStatus(hasSub, subWage, travelCost)
        : existing.claimStatus;
    await prisma.substitution.update({ where: { id: existing.id }, data: { ...data, claimStatus, updatedBy: user } });
    if (emp) await syncTorPositions(prisma, tor.id);
    return { jobId: existing.jobId, notice };
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const jobId = await nextJobId(workDate);
    try {
      await prisma.substitution.create({
        data: { ...data, jobId, claimStatus: initialClaimStatus(hasSub, subWage, travelCost), createdBy: user, updatedBy: user },
      });
      if (leave.code === "RESIGN" || leave.code === "VACANT") await syncTorPositions(prisma, tor.id);
      return { jobId, notice };
    } catch (e: unknown) {
      if ((e as { code?: string }).code !== "P2002") throw e; // ชน JOB_id กับผู้ใช้อื่น ลองเลขถัดไป
    }
  }
  return { error: "สร้าง JOB_id ไม่สำเร็จ ลองอีกครั้ง" };
}
