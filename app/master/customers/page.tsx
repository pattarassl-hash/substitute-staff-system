import { prisma } from "@/lib/db";
import { saveCompany, saveCustomer, saveTor } from "../actions";
import { toISODate } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function Customers() {
  const [companies, customers, posCounts] = await Promise.all([
    prisma.company.findMany({ orderBy: { code: "asc" } }),
    prisma.customer.findMany({ include: { company: true, tors: { orderBy: { reportSeq: "asc" } } }, orderBy: [{ companyId: "asc" }, { shortName: "asc" }] }),
    prisma.position.groupBy({ by: ["torId", "status"], _count: { _all: true } }),
  ]);
  const pc = (torId: number, status: string) => posCounts.find((p) => p.torId === torId && p.status === status)?._count._all ?? 0;
  return (
    <>
      <h1>หน่วยงานและ TOR</h1>
      <h2>สังกัด (หัวใบเบิก)</h2>
      {companies.map((c) => (
        <form key={c.id} action={saveCompany} className="card row">
          <input type="hidden" name="id" value={c.id} />
          <b style={{ width: 40 }}>{c.code}</b>
          <label>ชื่อไทย<input name="nameTh" defaultValue={c.nameTh} size={32} /></label>
          <label>ชื่ออังกฤษ<input name="nameEn" defaultValue={c.nameEn} size={28} /></label>
          <label>ชื่อหัวรายงาน 005<input name="name005" defaultValue={c.name005 ?? ""} size={30} /></label>
          <label style={{ flex: 1 }}>ที่อยู่ท้ายใบเบิก<input name="address" defaultValue={c.address ?? ""} /></label>
          <label>โทร<input name="phone" defaultValue={c.phone ?? ""} size={14} /></label>
          <label>แฟกซ์<input name="fax" defaultValue={c.fax ?? ""} size={12} /></label>
          <button className="secondary">บันทึก</button>
        </form>
      ))}

      <h2>หน่วยงาน</h2>
      {customers.map((cu) => (
        <div key={cu.id} className="card">
          <form action={saveCustomer} className="row">
            <input type="hidden" name="id" value={cu.id} />
            <label>สังกัดที่ถือสัญญา
              <select name="companyId" defaultValue={cu.companyId}>{companies.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}</select>
            </label>
            <label style={{ flex: 1 }}>ชื่อตามไฟล์ฐานข้อมูล<input name="name" defaultValue={cu.name} /></label>
            <label>ชื่อย่อ<input name="shortName" defaultValue={cu.shortName} size={14} /></label>
            <label>ค่าปรับ/วัน<input name="penaltyPerDay" type="number" defaultValue={cu.penaltyPerDay} style={{ width: 90 }} /></label>
            <label>สถานะ
              <select name="status" defaultValue={cu.status}>{["ใช้งาน", "ไม่ใช้งาน", "หมดสัญญา"].map((x) => <option key={x}>{x}</option>)}</select>
            </label>
            <input type="hidden" name="nameEn" value={cu.nameEn ?? ""} />
            <button className="secondary">บันทึก</button>
          </form>
          <table className="grid" style={{ marginTop: 10 }}>
            <thead><tr><th>ชุด 005</th><th>ตำแหน่ง (ตามไฟล์)</th><th>ชื่อแถว 005</th><th>ลำดับ</th><th>TOR</th><th>อัตราเงินเดือน (C)</th><th>มีผล</th><th>มีคน/ว่าง/ชะลอ</th><th></th></tr></thead>
            <tbody>
              {[...cu.tors, null].map((t) => (
                <tr key={t?.id ?? "new"}>
                  <td colSpan={9} style={{ padding: 0 }}>
                    <form action={saveTor} className="row" style={{ padding: 5, gap: 6 }}>
                      <input type="hidden" name="id" value={t?.id ?? ""} />
                      <input type="hidden" name="customerId" value={cu.id} />
                      <select name="reportGroup" defaultValue={t?.reportGroup ?? "ธุรการ"}><option>ธุรการ</option><option>พขร.</option></select>
                      <input name="positionName" defaultValue={t?.positionName ?? ""} placeholder="เช่น พนักงานขับรถ" required size={16} />
                      <input name="rowLabel" defaultValue={t?.rowLabel ?? cu.shortName} required size={22} />
                      <input name="reportSeq" type="number" defaultValue={t?.reportSeq ?? 99} style={{ width: 60 }} />
                      <input name="torCount" type="number" defaultValue={t?.torCount ?? 0} style={{ width: 70 }} required />
                      <input name="salaryRate" type="number" defaultValue={t?.salaryRate ?? 0} style={{ width: 90 }} />
                      <input name="effectiveFrom" type="date" defaultValue={toISODate(t?.effectiveFrom)} />
                      <span style={{ minWidth: 110 }}>{t ? `${pc(t.id, "มีคนครอง")} / ${pc(t.id, "ว่าง")} / ${pc(t.id, "ชะลอการจ้าง")}` : <span className="muted">เพิ่มแถว TOR</span>}</span>
                      <button className="secondary">{t ? "บันทึก" : "เพิ่ม"}</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {cu.tors.some((t) => t.salaryRate === 0) && <div className="alert warn" style={{ marginTop: 8 }}>ยังไม่ได้ตั้งอัตราเงินเดือนของบางแถว (ใช้คำนวณกลุ่ม C)</div>}
        </div>
      ))}
      <h2>เพิ่มหน่วยงานด้วยมือ</h2>
      <form action={saveCustomer} className="card row">
        <label>สังกัด<select name="companyId">{companies.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}</select></label>
        <label style={{ flex: 1 }}>ชื่อตามไฟล์ฐานข้อมูล<input name="name" required /></label>
        <label>ชื่อย่อ<input name="shortName" size={14} /></label>
        <label>ค่าปรับ/วัน<input name="penaltyPerDay" type="number" defaultValue={0} style={{ width: 90 }} /></label>
        <button>เพิ่ม</button>
      </form>
      <p className="muted">ปกติหน่วยงานใหม่เพิ่มผ่านหน้า Import ได้เลย ระบบสร้างหน่วยงานและแถว TOR ให้ แล้วค่อยมาตั้งอัตราเงินเดือนและชื่อแถว 005 ที่นี่</p>
    </>
  );
}
