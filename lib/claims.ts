import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { addDays } from "./dates";

export function claimableWhere(companyCode: string, from: Date, to: Date): Prisma.SubstitutionWhereInput {
  return {
    claimStatus: "ยังไม่เบิก",
    voucherId: null,
    subId: { not: null },
    workDate: { gte: from, lt: addDays(to, 1) },
    customer: { company: { code: companyCode } },
    OR: [{ subWage: { gt: 0 } }, { travelCost: { gt: 0 } }],
  };
}

export async function createBatch(opts: {
  companyCode: string;
  ids: number[];
  claimant: string;
  claimDate: Date;
  dueDate: Date | null;
  remark: string | null;
}): Promise<{ batchId?: number; error?: string }> {
  if (!opts.ids.length) return { error: "ยังไม่ได้เลือกรายการ" };
  if (!opts.claimant) return { error: "กรุณาระบุชื่อผู้เบิก" };
  try {
    const batchId = await prisma.$transaction(
      async (tx) => {
        const company = await tx.company.findUniqueOrThrow({ where: { code: opts.companyCode } });
        const items = await tx.substitution.findMany({
          where: {
            id: { in: opts.ids },
            claimStatus: "ยังไม่เบิก",
            voucherId: null,
            subId: { not: null },
            customer: { companyId: company.id },
          },
          orderBy: [{ workDate: "asc" }, { jobId: "asc" }],
        });
        if (items.length !== opts.ids.length) {
          throw new Error("มีบางรายการถูกนำเข้ารอบอื่นหรือถูกแก้ไขไปแล้ว กรุณาโหลดหน้าใหม่แล้วเลือกอีกครั้ง");
        }
        const y = String(opts.claimDate.getUTCFullYear() + 543).slice(2);
        const m = String(opts.claimDate.getUTCMonth() + 1).padStart(2, "0");
        const prefix = `${company.code}-${y}${m}-`;
        const last = await tx.claimBatch.findFirst({ where: { batchNo: { startsWith: prefix } }, orderBy: { batchNo: "desc" } });
        const batchNo = `${prefix}${String(last ? Number(last.batchNo.slice(prefix.length)) + 1 : 1).padStart(3, "0")}`;
        const batch = await tx.claimBatch.create({
          data: { batchNo, companyId: company.id, claimant: opts.claimant, claimDate: opts.claimDate, dueDate: opts.dueDate, remark: opts.remark },
        });
        const bySub = new Map<number, typeof items>();
        for (const it of items) bySub.set(it.subId!, [...(bySub.get(it.subId!) ?? []), it]);
        const subs = await tx.substitute.findMany({ where: { id: { in: [...bySub.keys()] } }, orderBy: { name: "asc" } });
        let n = 0;
        for (const s of subs) {
          const list = bySub.get(s.id)!;
          const totalWage = list.reduce((a, r) => a + r.subWage, 0);
          const totalTravel = list.reduce((a, r) => a + r.travelCost, 0);
          const v = await tx.claimVoucher.create({
            data: {
              batchId: batch.id,
              voucherNo: `${batchNo}-${String(++n).padStart(2, "0")}`,
              subId: s.id,
              totalWage,
              totalTravel,
              total: totalWage + totalTravel,
            },
          });
          // ล็อกแบบมีเงื่อนไข ป้องกันผู้ใช้ 2 คนดึงรายการเดียวกันพร้อมกัน
          const res = await tx.substitution.updateMany({
            where: { id: { in: list.map((r) => r.id) }, claimStatus: "ยังไม่เบิก", voucherId: null },
            data: { claimStatus: "อยู่ในรอบเบิก", voucherId: v.id },
          });
          if (res.count !== list.length) throw new Error("มีรายการถูกนำเข้ารอบอื่นพร้อมกัน กรุณาลองใหม่");
        }
        return batch.id;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 60_000 },
    );
    return { batchId };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function markBatchPaid(batchId: number, paidDate: Date) {
  return prisma.$transaction(async (tx) => {
    const b = await tx.claimBatch.findUniqueOrThrow({ where: { id: batchId } });
    if (b.status !== "รอเบิก") throw new Error(`รอบนี้สถานะ ${b.status} แล้ว`);
    await tx.substitution.updateMany({ where: { voucher: { batchId } }, data: { claimStatus: "เบิกแล้ว", claimedDate: paidDate } });
    await tx.claimBatch.update({ where: { id: batchId }, data: { status: "เบิกแล้ว", paidDate } });
  });
}

/** ยกเลิกรอบ (เฉพาะรอบที่ยังไม่จ่าย) ปลดรายการกลับเป็น ยังไม่เบิก */
export async function cancelBatch(batchId: number, reason: string, user: string) {
  return prisma.$transaction(async (tx) => {
    const b = await tx.claimBatch.findUniqueOrThrow({ where: { id: batchId } });
    if (b.status !== "รอเบิก") throw new Error("ยกเลิกได้เฉพาะรอบที่ยังไม่จ่าย");
    const items = await tx.substitution.findMany({ where: { voucher: { batchId } }, select: { jobId: true } });
    await tx.substitution.updateMany({ where: { voucher: { batchId } }, data: { claimStatus: "ยังไม่เบิก", voucherId: null } });
    const note = `ยกเลิกโดย ${user}: ${reason || "-"} · รายการที่ปลด ${items.map((i) => i.jobId).join(", ")}`;
    await tx.claimBatch.update({ where: { id: batchId }, data: { status: "ยกเลิก", remark: [b.remark, note].filter(Boolean).join("\n") } });
  });
}
