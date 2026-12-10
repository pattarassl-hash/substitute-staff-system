import type { Prisma, PrismaClient } from "@prisma/client";
import { addDays, daysBetween, parseISODate, todayISO } from "./dates";

type Tx = PrismaClient | Prisma.TransactionClient;

export const RESIGN_TO_VACANT_DAYS = 30;

/** พนักงานยังครองอัตราอยู่หรือไม่ (ลาออกไม่เกิน 30 วันยังถือว่าครองอยู่) */
export function holdsPosition(e: { status: string; resignDate: Date | null }, today: Date): boolean {
  if (e.status !== "ลาออก") return true;
  if (!e.resignDate) return false;
  return daysBetween(e.resignDate, today) < RESIGN_TO_VACANT_DAYS;
}

/**
 * ปรับตาราง M_Position ของแถว TOR ให้ตรงกับพนักงานปัจจุบัน
 * - สร้างอัตราให้ครบ torCount
 * - พนักงานลาออกครบ 30 วัน → อัตรากลายเป็น "ว่าง"
 * - อัตราที่ไม่มีคนและไม่เคยว่าง → "ชะลอการจ้าง"
 * คืนจำนวนพนักงานที่เกิน TOR (ต้องตรวจสอบ)
 */
export async function syncTorPositions(tx: Tx, torId: number): Promise<{ over: number }> {
  const today = parseISODate(todayISO())!;
  const tor = await tx.tor.findUniqueOrThrow({ where: { id: torId } });
  const emps = await tx.employee.findMany({ where: { torId }, orderBy: { code: "asc" } });
  const holding = emps.filter((e) => holdsPosition(e, today));
  const holdingIds = new Set(holding.map((e) => e.id));
  const empById = new Map(emps.map((e) => [e.id, e]));

  let positions = await tx.position.findMany({ where: { torId }, orderBy: { seq: "asc" } });

  // เพิ่มอัตราให้ครบ TOR
  for (let seq = positions.length + 1; seq <= tor.torCount; seq++) {
    await tx.position.create({ data: { torId, seq, status: "ชะลอการจ้าง" } });
  }
  // ลดอัตราส่วนเกิน (เฉพาะอัตราที่ไม่มีคนครอง เรียงจากท้าย)
  positions = await tx.position.findMany({ where: { torId }, orderBy: { seq: "asc" } });
  if (positions.length > tor.torCount) {
    let toRemove = positions.length - tor.torCount;
    for (const p of [...positions].reverse()) {
      if (toRemove === 0) break;
      if (p.employeeId && holdingIds.has(p.employeeId)) continue;
      await tx.position.delete({ where: { id: p.id } });
      toRemove--;
    }
    positions = await tx.position.findMany({ where: { torId }, orderBy: { seq: "asc" } });
  }

  // ปลดพนักงานที่ไม่ได้ครองอัตราแล้ว
  for (const p of positions) {
    if (p.employeeId && !holdingIds.has(p.employeeId)) {
      const e = empById.get(p.employeeId);
      const vacantFrom = e?.resignDate ? addDays(e.resignDate, RESIGN_TO_VACANT_DAYS) : today;
      await tx.position.update({ where: { id: p.id }, data: { employeeId: null, status: "ว่าง", vacantFrom } });
      p.employeeId = null;
      p.status = "ว่าง";
    }
  }

  // จัดพนักงานที่ยังไม่มีอัตรา ลงอัตราว่างก่อน แล้วจึงอัตราชะลอการจ้าง
  const assigned = new Set(positions.filter((p) => p.employeeId).map((p) => p.employeeId!));
  const unassigned = holding.filter((e) => !assigned.has(e.id));
  const free = positions
    .filter((p) => !p.employeeId)
    .sort((a, b) => (a.status === "ว่าง" ? 0 : 1) - (b.status === "ว่าง" ? 0 : 1) || a.seq - b.seq);
  let over = 0;
  for (const e of unassigned) {
    const p = free.shift();
    if (!p) {
      over++;
      continue;
    }
    // อัตราอาจถูกผูกกับพนักงานคนนี้ในแถว TOR อื่น (ย้ายหน่วยงาน) ต้องปลดก่อน
    await tx.position.updateMany({ where: { employeeId: e.id }, data: { employeeId: null, status: "ว่าง", vacantFrom: today } });
    await tx.position.update({ where: { id: p.id }, data: { employeeId: e.id, status: "มีคนครอง", vacantFrom: null } });
  }
  return { over };
}

export async function syncAllPositions(tx: Tx): Promise<{ torId: number; over: number }[]> {
  const tors = await tx.tor.findMany({ select: { id: true } });
  const out = [];
  for (const t of tors) out.push({ torId: t.id, ...(await syncTorPositions(tx, t.id)) });
  return out;
}

/** จำนวนอัตราชะลอการจ้างต่อแถว TOR */
export async function deferredCounts(tx: Tx): Promise<Map<number, number>> {
  const rows = await tx.position.groupBy({ by: ["torId"], where: { status: "ชะลอการจ้าง" }, _count: { _all: true } });
  return new Map(rows.map((r) => [r.torId, r._count._all]));
}
