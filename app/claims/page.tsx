import { prisma } from "@/lib/db";
import { fmtThaiDate } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function Claims() {
  const batches = await prisma.claimBatch.findMany({
    include: { company: true, vouchers: true },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return (
    <>
      <h1>รอบเบิกทั้งหมด</h1>
      <p><a className="btn" href="/claims/new">+ สร้างรอบเบิก</a></p>
      <table className="grid">
        <thead>
          <tr><th>เลขรอบ</th><th>สังกัด</th><th>วันที่เบิก</th><th>ผู้เบิก</th><th className="num">ใบเบิก</th><th className="num">ยอดรวม</th><th>สถานะ</th><th>วันที่จ่าย</th></tr>
        </thead>
        <tbody>
          {batches.map((b) => (
            <tr key={b.id}>
              <td><a href={`/claims/${b.id}`}>{b.batchNo}</a></td>
              <td>{b.company.code}</td>
              <td>{fmtThaiDate(b.claimDate)}</td>
              <td>{b.claimant}</td>
              <td className="num">{b.vouchers.length}</td>
              <td className="num">{b.vouchers.reduce((a, v) => a + v.total, 0).toLocaleString()}</td>
              <td><span className={`badge ${b.status === "เบิกแล้ว" ? "done" : b.status === "ยกเลิก" ? "none" : "lock"}`}>{b.status}</span></td>
              <td>{fmtThaiDate(b.paidDate)}</td>
            </tr>
          ))}
          {batches.length === 0 && <tr><td colSpan={8} className="muted">ยังไม่มีรอบเบิก</td></tr>}
        </tbody>
      </table>
    </>
  );
}
