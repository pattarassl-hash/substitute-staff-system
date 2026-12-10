"use client";
import { useActionState } from "react";
import { uploadAction } from "@/app/import/actions";

export default function UploadForm() {
  const [state, action, pending] = useActionState(uploadAction, {});
  return (
    <form action={action} className="card row">
      {state.error && <div className="alert err" style={{ width: "100%" }}>{state.error}</div>}
      <label>ไฟล์ฐานข้อมูลหน่วยงานและพนักงาน (.xlsx)<input type="file" name="file" accept=".xlsx" required /></label>
      <button disabled={pending}>{pending ? "กำลังตรวจไฟล์..." : "ตรวจไฟล์ (ยังไม่บันทึก)"}</button>
    </form>
  );
}
