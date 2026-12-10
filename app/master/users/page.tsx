import { prisma } from "@/lib/db";
import { saveUser } from "../actions";

export const dynamic = "force-dynamic";

export default async function Users() {
  const users = await prisma.appUser.findMany({ orderBy: { username: "asc" } });
  return (
    <>
      <h1>ผู้ใช้งาน</h1>
      <p className="muted">ทุกคนใช้สิทธิ์เท่ากัน ระบบเก็บชื่อผู้บันทึก/แก้ไขในทุกรายการ · เว้นช่องรหัสผ่านไว้ถ้าไม่ต้องการเปลี่ยน</p>
      <div className="card">
        {[...users, undefined].map((u) => (
          <form key={u?.id ?? "new"} action={saveUser} className="row" style={{ gap: 6, padding: "6px 0", borderBottom: "1px solid var(--line)" }}>
            <input name="username" defaultValue={u?.username} readOnly={!!u} placeholder="ชื่อผู้ใช้" required />
            <input name="displayName" defaultValue={u?.displayName} placeholder="ชื่อที่แสดง" />
            <input name="password" type="password" placeholder={u ? "รหัสผ่านใหม่" : "รหัสผ่าน"} required={!u} minLength={8} />
            <label style={{ flexDirection: "row", alignItems: "center" }}><input type="checkbox" name="active" defaultChecked={u?.active ?? true} /> ใช้งาน</label>
            <button className={u ? "secondary" : ""}>{u ? "บันทึก" : "เพิ่มผู้ใช้"}</button>
          </form>
        ))}
      </div>
    </>
  );
}
