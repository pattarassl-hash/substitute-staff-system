import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { loadFormData } from "@/lib/entries";
import { fmtThaiDate, toISODate } from "@/lib/dates";
import { LOCKED_STATUSES } from "@/lib/calc";
import EntryForm from "@/components/EntryForm";

export const dynamic = "force-dynamic";

export default async function EditEntry({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const e = await prisma.substitution.findUnique({ where: { id: Number(id) } });
  if (!e) notFound();
  const data = await loadFormData();
  const date = toISODate(e.workDate);
  return (
    <>
      <h1>แก้ไขรายการ {e.jobId} · {fmtThaiDate(e.workDate)}</h1>
      <p><a href={`/entries?date=${date}`}>‹ กลับไปวันที่ {fmtThaiDate(e.workDate)}</a></p>
      {LOCKED_STATUSES.includes(e.claimStatus) ? (
        <div className="alert warn">รายการนี้ {e.claimStatus} แก้ไขไม่ได้ ต้องยกเลิกรอบเบิกก่อน</div>
      ) : (
        <EntryForm
          data={data}
          date={date}
          initial={{
            id: e.id, customerId: e.customerId, torId: e.torId, absentEmpId: e.absentEmpId, leaveCode: e.leaveCode,
            subId: e.subId, subWage: e.subWage, travelCost: e.travelCost, otherPenalty: e.otherPenalty, remark: e.remark,
          }}
        />
      )}
    </>
  );
}
