import { prisma } from "@/lib/db";
import { saveSubstitute } from "../actions";

export const dynamic = "force-dynamic";

type S = Awaited<ReturnType<typeof prisma.substitute.findMany>>[number];

function Row({ s, companies }: { s?: S; companies: { id: number; code: string }[] }) {
  return (
    <form action={saveSubstitute} className="row" style={{ gap: 6, padding: "6px 0", borderBottom: "1px solid var(--line)" }}>
      <input type="hidden" name="id" value={s?.id ?? ""} />
      <input name="code" defaultValue={s?.code} placeholder="รหัส" required size={8} />
      <input name="name" defaultValue={s?.name} placeholder="ชื่อ-นามสกุล" required size={22} />
      <select name="type" defaultValue={s?.type ?? "On call"}><option>On call</option><option>กองกลาง-แมส</option></select>
      <select name="companyId" defaultValue={s?.companyId ?? ""}><option value="">สังกัด</option>{companies.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}</select>
      <input name="phone" defaultValue={s?.phone ?? ""} placeholder="โทร" size={10} />
      <input name="bankName" defaultValue={s?.bankName ?? ""} placeholder="ธนาคาร" size={12} />
      <input name="accountType" defaultValue={s?.accountType ?? ""} placeholder="ประเภทบัญชี" size={9} />
      <input name="accountNo" defaultValue={s?.accountNo ?? ""} placeholder="เลขที่บัญชี" size={13} />
      <input name="defaultWage" type="number" defaultValue={s?.defaultWage ?? 0} title="ค่าแทนงานตั้งต้น" style={{ width: 75 }} />
      <input name="defaultTravel" type="number" defaultValue={s?.defaultTravel ?? 0} title="ค่าเดินทางตั้งต้น" style={{ width: 65 }} />
      <label style={{ flexDirection: "row", alignItems: "center" }}><input type="checkbox" name="active" defaultChecked={s?.active ?? true} /> ใช้งาน</label>
      <button className={s ? "secondary" : ""}>{s ? "บันทึก" : "เพิ่ม"}</button>
    </form>
  );
}

export default async function Substitutes() {
  const [subs, companies] = await Promise.all([
    prisma.substitute.findMany({ orderBy: [{ active: "desc" }, { code: "asc" }] }),
    prisma.company.findMany({ orderBy: { code: "asc" } }),
  ]);
  return (
    <>
      <h1>พนักงานทดแทน</h1>
      <p className="muted">ช่องท้าย: ค่าแทนงานและค่าเดินทางตั้งต้น (ระบบเติมให้ตอนบันทึกรายการ แก้ได้) · เลขบัญชีใช้พิมพ์บนใบเบิก ถ้ามีเลขบัญชีจะติ๊ก "เงินโอน" ให้</p>
      <div className="card">
        <b>เพิ่มผู้แทนใหม่</b>
        <Row companies={companies} />
      </div>
      <div className="card">
        {subs.map((s) => <Row key={s.id} s={s} companies={companies} />)}
        {subs.length === 0 && <p className="muted">ยังไม่มีพนักงานทดแทน</p>}
      </div>
    </>
  );
}
