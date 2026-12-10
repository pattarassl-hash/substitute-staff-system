import { prisma } from "@/lib/db";
import { saveEmployee } from "../actions";
import { fmtThaiDate, toISODate } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function Employees({ searchParams }: { searchParams: Promise<{ q?: string; customerId?: string; status?: string }> }) {
  const sp = await searchParams;
  const customers = await prisma.customer.findMany({ orderBy: { shortName: "asc" } });
  const where = {
    ...(sp.q ? { OR: [{ nameTh: { contains: sp.q } }, { code: { contains: sp.q } }] } : {}),
    ...(sp.customerId ? { customerId: Number(sp.customerId) } : {}),
    ...(sp.status ? { status: sp.status } : {}),
  };
  const [emps, count] = await Promise.all([
    prisma.employee.findMany({ where, include: { customer: true, company: true }, orderBy: { code: "asc" }, take: 200 }),
    prisma.employee.count({ where }),
  ]);
  return (
    <>
      <h1>พนักงานประจำ</h1>
      <form className="card row">
        <label>ค้นหา<input name="q" defaultValue={sp.q} placeholder="ชื่อหรือรหัส" /></label>
        <label>หน่วยงาน
          <select name="customerId" defaultValue={sp.customerId ?? ""}>
            <option value="">ทั้งหมด</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.shortName}</option>)}
          </select>
        </label>
        <label>สถานะ
          <select name="status" defaultValue={sp.status ?? ""}><option value="">ทั้งหมด</option><option>ทำงาน</option><option>ลาออก</option><option>พักงาน</option></select>
        </label>
        <button>ค้นหา</button>
        <span className="muted">พบ {count.toLocaleString()} คน{count > 200 ? " (แสดง 200 คนแรก)" : ""}</span>
      </form>
      <p className="muted">ข้อมูลพนักงานมาจาก Import · ที่นี่แก้เฉพาะเงินเดือน ค่าปรับ สถานะ และวันลาออก (ลาออกครบ 30 วัน อัตราจะกลายเป็น ตำแหน่งว่าง)</p>
      <table className="grid">
        <thead><tr><th>รหัส</th><th>ชื่อ</th><th>สังกัด</th><th>หน่วยงาน</th><th>ตำแหน่ง</th><th>เริ่มงาน</th><th>สัญญา</th><th>เงินเดือน / ค่าปรับ / สถานะ / วันลาออก</th></tr></thead>
        <tbody>
          {emps.map((e) => (
            <tr key={e.id}>
              <td>{e.code}</td><td>{e.nameTh}</td><td>{e.company.code}</td><td>{e.customer.shortName}</td><td>{e.positionTh}</td>
              <td>{fmtThaiDate(e.startDate)}</td><td>{e.contractText}</td>
              <td>
                <form action={saveEmployee} className="row" style={{ gap: 4 }}>
                  <input type="hidden" name="id" value={e.id} />
                  <input name="salary" type="number" defaultValue={e.salary} style={{ width: 85 }} />
                  <input name="penalty" type="number" defaultValue={e.penalty} style={{ width: 70 }} />
                  <select name="status" defaultValue={e.status}><option>ทำงาน</option><option>ลาออก</option><option>พักงาน</option></select>
                  <input name="resignDate" type="date" defaultValue={toISODate(e.resignDate)} />
                  <button className="secondary" style={{ padding: "3px 8px" }}>บันทึก</button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
