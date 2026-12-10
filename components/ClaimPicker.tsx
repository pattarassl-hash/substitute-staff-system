"use client";
import { useActionState, useState } from "react";
import { createBatchAction } from "@/app/claims/actions";

export interface Item { id: number; date: string; jobId: string; unit: string; sub: string; wage: number; travel: number; remark: string }

export default function ClaimPicker({ items, company, today, userName }: { items: Item[]; company: string; today: string; userName: string }) {
  const [state, action, pending] = useActionState(createBatchAction, {});
  const [sel, setSel] = useState<Set<number>>(new Set(items.map((i) => i.id)));
  const toggle = (id: number) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const chosen = items.filter((i) => sel.has(i.id));
  const total = chosen.reduce((a, i) => a + i.wage + i.travel, 0);
  const people = new Set(chosen.map((i) => i.sub)).size;

  return (
    <form action={action}>
      {state.error && <div className="alert err">{state.error}</div>}
      <input type="hidden" name="company" value={company} />
      <div className="card row">
        <label>ชื่อผู้เบิก<input name="claimant" defaultValue={userName} required /></label>
        <label>วันที่เบิก<input type="date" name="claimDate" defaultValue={today} required /></label>
        <label>ขอรับเงินภายในวันที่<input type="date" name="dueDate" /></label>
        <label style={{ flex: 1 }}>หมายเหตุ<input name="remark" /></label>
        <div>
          <div className="muted" style={{ fontSize: 13 }}>เลือก {chosen.length} รายการ · {people} คน · {total.toLocaleString()} บาท</div>
          <button disabled={pending || chosen.length === 0}>ยืนยันสร้างรอบเบิกและล็อกรายการ</button>
        </div>
      </div>
      <table className="grid">
        <thead>
          <tr>
            <th><input type="checkbox" checked={sel.size === items.length && items.length > 0} onChange={(e) => setSel(e.target.checked ? new Set(items.map((i) => i.id)) : new Set())} /></th>
            <th>วันที่</th><th>JOB_id</th><th>หน่วยงาน</th><th>ผู้แทน</th><th className="num">ค่าจ้าง</th><th className="num">ค่าเดินทาง</th><th>หมายเหตุ</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id}>
              <td><input type="checkbox" name="ids" value={i.id} checked={sel.has(i.id)} onChange={() => toggle(i.id)} /></td>
              <td>{i.date}</td><td>{i.jobId}</td><td>{i.unit}</td><td>{i.sub}</td>
              <td className="num">{i.wage.toLocaleString()}</td><td className="num">{i.travel.toLocaleString()}</td><td>{i.remark}</td>
            </tr>
          ))}
          {items.length === 0 && <tr><td colSpan={8} className="muted">ไม่มีรายการที่รอเบิกในช่วงนี้</td></tr>}
        </tbody>
      </table>
    </form>
  );
}
