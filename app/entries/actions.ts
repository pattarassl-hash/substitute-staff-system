"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { saveEntry, NO_EMPLOYEE_CODES } from "@/lib/entries";
import { LOCKED_STATUSES } from "@/lib/calc";
import { addDays, parseISODate } from "@/lib/dates";

const num = (v: FormDataEntryValue | null) => {
  const n = Number(String(v ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};
const idOrNull = (v: FormDataEntryValue | null) => (v && String(v) !== "" ? Number(v) : null);

export type EntryState = { error?: string; ok?: string; seq?: number };

export async function saveEntryAction(_: EntryState, fd: FormData): Promise<EntryState> {
  const user = await requireUser();
  const r = await saveEntry(
    {
      id: idOrNull(fd.get("id")) ?? undefined,
      workDate: String(fd.get("workDate") || ""),
      torId: Number(fd.get("torId") || 0),
      absentEmpId: idOrNull(fd.get("absentEmpId")),
      leaveCode: String(fd.get("leaveCode") || ""),
      subId: idOrNull(fd.get("subId")),
      subWage: num(fd.get("subWage")),
      travelCost: num(fd.get("travelCost")),
      otherPenalty: num(fd.get("otherPenalty")),
      remark: String(fd.get("remark") || "").trim() || null,
    },
    user.name,
  );
  if (r.error) return { error: r.error };
  revalidatePath("/entries");
  return { ok: `บันทึก ${r.jobId} แล้ว${r.notice ? ` · ${r.notice}` : ""}`, seq: Date.now() };
}

export async function deleteEntryAction(fd: FormData) {
  await requireUser();
  const id = Number(fd.get("id"));
  const e = await prisma.substitution.findUnique({ where: { id } });
  if (!e || LOCKED_STATUSES.includes(e.claimStatus)) return;
  await prisma.substitution.delete({ where: { id } });
  revalidatePath("/entries");
}

/** คัดลอกรายการต่อเนื่อง (กลุ่ม C: ลาออก พักงาน ตำแหน่งว่าง ฯลฯ) จากวันก่อนหน้ามาวันนี้ */
export async function copyOngoingAction(fd: FormData) {
  const user = await requireUser();
  const date = parseISODate(String(fd.get("date")));
  if (!date) return;
  const prev = await prisma.substitution.findMany({
    where: { workDate: addDays(date, -1), leaveType: { group: "C" } },
    orderBy: { jobId: "asc" },
  });
  for (const p of prev) {
    await saveEntry(
      {
        workDate: date.toISOString().slice(0, 10),
        torId: p.torId,
        absentEmpId: NO_EMPLOYEE_CODES.includes(p.leaveCode) ? null : p.absentEmpId,
        leaveCode: p.leaveCode,
        subId: p.subId,
        subWage: p.subWage,
        travelCost: p.travelCost,
        otherPenalty: 0,
        remark: p.remark,
      },
      user.name,
    ); // รายการที่ซ้ำหรือผิดเงื่อนไขจะถูกข้ามเอง
  }
  revalidatePath("/entries");
}
