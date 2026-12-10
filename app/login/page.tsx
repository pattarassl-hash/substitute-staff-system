"use client";
import { useActionState } from "react";
import { login } from "./actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, {});
  return (
    <div style={{ maxWidth: 360, margin: "80px auto" }} className="card">
      <h1>เข้าสู่ระบบ</h1>
      <p className="muted">ระบบบันทึกพนักงานทดแทน</p>
      {state?.error && <div className="alert err">{state.error}</div>}
      <form action={action} style={{ display: "grid", gap: 12 }}>
        <label>ชื่อผู้ใช้<input name="username" required autoFocus /></label>
        <label>รหัสผ่าน<input name="password" type="password" required /></label>
        <button disabled={pending}>เข้าสู่ระบบ</button>
      </form>
    </div>
  );
}
