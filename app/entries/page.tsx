import { prisma } from "@/lib/db";
import { loadFormData } from "@/lib/entries";
import { addDays, fmtThaiDate, parseISODate, todayISO, toISODate } from "@/lib/dates";
import { LOCKED_STATUSES } from "@/lib/calc";
import EntryForm from "@/components/EntryForm";
import ClaimBadge from "@/components/ClaimBadge";
import Money from "@/components/Money";
import { copyOngoingAction, deleteEntryAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function EntriesPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const sp = await searchParams;
  const date = parseISODate(sp.date) ? sp.date! : todayISO();
  const d = parseISODate(date)!;
  const [data, rows] = await Promise.all([
    loadFormData(),
    prisma.substitution.findMany({
      where: { workDate: d },
      include: { customer: true, tor: true, absentEmp: true, sub: true, leaveType: true },
      orderBy: { jobId: "asc" },
    }),
  ]);
  const totals = rows.reduce(
    (a, r) => ({ wage: a.wage + r.subWage + r.travelCost, diff: a.diff + r.costDiff, sb: a.sb + (r.subId ? 1 : 0) }),
    { wage: 0, diff: 0, sb: 0 },
  );

  return (
    <>
      <h1>บันทึกทดแทนรายวัน</h1>
      <div className="toolbar">
        <a className="btn secondary" href={`/entries?date=${toISODate(addDays(d, -1))}`}>‹ วันก่อน</a>
        <form>
          <input type="date" name="date" defaultValue={date} />
          <button className="secondary" style={{ marginLeft: 6 }}>ไป</button>
        </form>
        <a className="btn secondary" href={`/entries?date=${toISODate(addDays(d, 1))}`}>วันถัดไป ›</a>
        <b style={{ marginLeft: 8 }}>วันที่ {fmtThaiDate(d)}</b>
        <form action={copyOngoingAction} style={{ marginLeft: "auto" }}>
          <input type="hidden" name="date" value={date} />
          <button className="secondary" title="ลาออก พักงาน ตำแหน่งว่าง ฯลฯ ที่ยังต่อเนื่อง">คัดลอกรายการกลุ่ม C จากวันก่อน</button>
        </form>
      </div>

      <EntryForm data={data} date={date} />

      <h2>
        รายการวันนี้ {rows.length} รายการ · มีคนแทน {totals.sb} · ขาดส่ง {rows.length - totals.sb}
      </h2>
      <div className="scroll">
        <table className="grid">
          <thead>
            <tr>
              <th>JOB_id</th><th>หน่วยงาน</th><th>ผู้ลา</th><th>ประเภท</th><th>ผู้แทน</th>
              <th className="num">ค่าแทน</th><th className="num">เดินทาง</th><th className="num">หักค่าแรง</th>
              <th className="num">ค่าปรับ</th><th className="num">ลูกค้าปรับ</th><th className="num">ส่วนต่าง</th>
              <th>สถานะเบิก</th><th>หมายเหตุ</th><th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const locked = LOCKED_STATUSES.includes(r.claimStatus);
              return (
                <tr key={r.id}>
                  <td>{r.jobId}</td>
                  <td>{r.tor.rowLabel}</td>
                  <td>{r.absentEmp ? `${r.absentEmp.nameTh}` : <span className="muted">—</span>}</td>
                  <td>{r.leaveType.name} <span className="muted">({r.leaveType.group})</span></td>
                  <td>{r.sub ? r.sub.name : <span className="neg">ขาดส่ง</span>}</td>
                  <td className="num"><Money v={r.subWage} /></td>
                  <td className="num"><Money v={r.travelCost} /></td>
                  <td className="num"><Money v={r.wageDeduct} /></td>
                  <td className="num"><Money v={r.contractPenalty + r.otherPenalty} /></td>
                  <td className="num"><Money v={r.customerPenalty} /></td>
                  <td className="num"><Money v={r.costDiff} sign /></td>
                  <td><ClaimBadge status={r.claimStatus} /></td>
                  <td>{r.remark}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {!locked && (
                      <>
                        <a href={`/entries/${r.id}`}>แก้ไข</a>{" "}
                        <form action={deleteEntryAction} style={{ display: "inline" }}>
                          <input type="hidden" name="id" value={r.id} />
                          <button className="secondary" style={{ padding: "1px 8px", marginLeft: 6 }}>ลบ</button>
                        </form>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
            {rows.length > 0 && (
              <tr className="total">
                <td colSpan={5}>รวม</td>
                <td className="num" colSpan={2}><Money v={totals.wage} /></td>
                <td colSpan={3}></td>
                <td className="num"><Money v={totals.diff} sign /></td>
                <td colSpan={3}></td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
