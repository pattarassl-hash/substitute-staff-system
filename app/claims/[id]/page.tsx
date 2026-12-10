import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { fmtThaiDate, todayISO } from "@/lib/dates";
import { cancelBatchAction, markPaidAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function Batch({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await prisma.claimBatch.findUnique({
    where: { id: Number(id) },
    include: { company: true, vouchers: { include: { sub: true, substitutions: true }, orderBy: { voucherNo: "asc" } } },
  });
  if (!b) notFound();
  const total = b.vouchers.reduce((a, v) => a + v.total, 0);
  return (
    <>
      <h1>รอบเบิก {b.batchNo}</h1>
      <div className="card">
        <div className="row" style={{ gap: 28 }}>
          <div>สังกัด <b>{b.company.code}</b></div>
          <div>ผู้เบิก <b>{b.claimant}</b></div>
          <div>วันที่เบิก <b>{fmtThaiDate(b.claimDate)}</b></div>
          <div>ขอรับเงินภายใน <b>{fmtThaiDate(b.dueDate) || "-"}</b></div>
          <div>สถานะ <b>{b.status}</b>{b.paidDate && ` (จ่าย ${fmtThaiDate(b.paidDate)})`}</div>
          <div>ยอดรวม <b>{total.toLocaleString()}</b> บาท</div>
        </div>
        {b.remark && <pre className="muted" style={{ whiteSpace: "pre-wrap", fontFamily: "inherit" }}>{b.remark}</pre>}
      </div>
      {b.status !== "ยกเลิก" && (
        <div className="toolbar">
          <a className="btn" href={`/claims/${b.id}/vouchers`} target="_blank">พิมพ์ใบเบิกรายบุคคลทั้งรอบ</a>
          <a className="btn secondary" href={`/claims/${b.id}/summary`}>สรุปรายการเบิกประจำรอบ</a>
        </div>
      )}
      {b.status === "รอเบิก" && (
        <div className="card row">
          <form action={markPaidAction} className="row">
            <input type="hidden" name="id" value={b.id} />
            <label>วันที่จ่ายเงิน<input type="date" name="paidDate" defaultValue={todayISO()} required /></label>
            <button>บันทึกจ่ายแล้ว</button>
          </form>
          <form action={cancelBatchAction} className="row" style={{ marginLeft: "auto" }}>
            <input type="hidden" name="id" value={b.id} />
            <label>เหตุผลที่ยกเลิก<input name="reason" required /></label>
            <button className="danger">ยกเลิกรอบ (ปลดรายการกลับเป็น ยังไม่เบิก)</button>
          </form>
        </div>
      )}
      <table className="grid">
        <thead><tr><th>เลขใบเบิก</th><th>ผู้แทน</th><th className="num">รายการ</th><th className="num">ค่าจ้าง</th><th className="num">ค่าเดินทาง</th><th className="num">รวม</th></tr></thead>
        <tbody>
          {b.vouchers.map((v) => (
            <tr key={v.id}>
              <td><a href={`/claims/${b.id}/vouchers?v=${v.id}`} target="_blank">{v.voucherNo}</a></td>
              <td>{v.sub.name}</td>
              <td className="num">{v.substitutions.length}</td>
              <td className="num">{v.totalWage.toLocaleString()}</td>
              <td className="num">{v.totalTravel.toLocaleString()}</td>
              <td className="num">{v.total.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
