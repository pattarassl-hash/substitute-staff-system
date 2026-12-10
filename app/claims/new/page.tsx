import { prisma } from "@/lib/db";
import { claimableWhere } from "@/lib/claims";
import { fmtThaiDate, parseISODate, todayISO } from "@/lib/dates";
import { requireUser } from "@/lib/auth";
import ClaimPicker from "@/components/ClaimPicker";

export const dynamic = "force-dynamic";

export default async function NewClaim({ searchParams }: { searchParams: Promise<{ company?: string; from?: string; to?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const company = sp.company === "PNC" ? "PNC" : "SPE";
  const from = sp.from || todayISO().slice(0, 8) + "01";
  const to = sp.to || todayISO();
  const rows = await prisma.substitution.findMany({
    where: claimableWhere(company, parseISODate(from)!, parseISODate(to)!),
    include: { tor: true, sub: true },
    orderBy: [{ workDate: "asc" }, { jobId: "asc" }],
  });
  return (
    <>
      <h1>สร้างรอบเบิก</h1>
      <p className="muted">แสดงเฉพาะรายการที่หน่วยงานอยู่ในสังกัดที่เลือก มีผู้แทน มีค่าแทนงานหรือค่าเดินทาง และสถานะ ยังไม่เบิก · ติ๊กออกรายการที่ยังไม่เบิกรอบนี้ได้ รายการจะรอรอบต่อไป</p>
      <form className="card row">
        <label>สังกัด (ตามสัญญาหน่วยงาน)
          <select name="company" defaultValue={company}><option>SPE</option><option>PNC</option></select>
        </label>
        <label>วันที่แทนงาน ตั้งแต่<input type="date" name="from" defaultValue={from} /></label>
        <label>ถึง<input type="date" name="to" defaultValue={to} /></label>
        <button className="secondary">ดึงรายการ</button>
      </form>
      <ClaimPicker
        key={`${company}${from}${to}${rows.length}`}
        company={company}
        today={todayISO()}
        userName={user.name}
        items={rows.map((r) => ({
          id: r.id, date: fmtThaiDate(r.workDate), jobId: r.jobId, unit: r.tor.rowLabel, sub: r.sub!.name,
          wage: r.subWage, travel: r.travelCost, remark: r.remark ?? "",
        }))}
      />
    </>
  );
}
