import { prisma } from "@/lib/db";
import { LEAVE_GROUPS } from "@/lib/calc";
import { saveLeaveType } from "../actions";

export const dynamic = "force-dynamic";

export default async function LeaveTypes() {
  const types = await prisma.leaveType.findMany({ orderBy: { sortOrder: "asc" } });
  const row = (t?: (typeof types)[number]) => (
    <form key={t?.code ?? "new"} action={saveLeaveType} className="row" style={{ gap: 6, padding: "6px 0", borderBottom: "1px solid var(--line)" }}>
      <input name="code" defaultValue={t?.code} placeholder="รหัส" readOnly={!!t} required size={14} />
      <input name="name" defaultValue={t?.name} placeholder="ชื่อ" required size={22} />
      <select name="group" defaultValue={t?.group ?? "A"}>
        {Object.entries(LEAVE_GROUPS).map(([g, d]) => <option key={g} value={g}>{g} {d}</option>)}
      </select>
      <input name="sortOrder" type="number" defaultValue={t?.sortOrder ?? 99} style={{ width: 60 }} />
      <label style={{ flexDirection: "row", alignItems: "center" }}><input type="checkbox" name="active" defaultChecked={t?.active ?? true} /> ใช้งาน</label>
      <button className={t ? "secondary" : ""}>{t ? "บันทึก" : "เพิ่ม"}</button>
    </form>
  );
  return (
    <>
      <h1>ประเภทการลา</h1>
      <p className="muted">กลุ่มกำหนดวิธีคำนวณ: A ไม่หัก · B1 หักเงินเดือน÷30 · B2 + ค่าปรับตามสัญญา (ลูกค้าปรับบริษัทเสมอ) · B3 + ค่าปรับกรอกเอง · C เทียบกับอัตราเงินเดือน · รหัส VACANT และ NEW_POS ไม่ต้องเลือกผู้ลา</p>
      <div className="card">{row()}</div>
      <div className="card">{types.map((t) => row(t))}</div>
    </>
  );
}
