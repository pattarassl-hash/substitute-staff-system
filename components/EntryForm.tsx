"use client";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { calculate, LEAVE_GROUPS, type LeaveGroup } from "@/lib/calc";
import { saveEntryAction, type EntryState } from "@/app/entries/actions";
import type { FormData_ } from "@/lib/entries";

const NO_EMP = ["VACANT", "NEW_POS"];

export interface EntryInitial {
  id?: number;
  torId?: number;
  customerId?: number;
  absentEmpId?: number | null;
  leaveCode?: string;
  subId?: number | null;
  subWage?: number;
  travelCost?: number;
  otherPenalty?: number;
  remark?: string | null;
}

export default function EntryForm({ data, date, initial }: { data: FormData_; date: string; initial?: EntryInitial }) {
  const [state, action, pending] = useActionState<EntryState, FormData>(saveEntryAction, {});
  const [customerId, setCustomerId] = useState<number | "">(initial?.customerId ?? "");
  const [torId, setTorId] = useState<number | "">(initial?.torId ?? "");
  const [empId, setEmpId] = useState<number | "">(initial?.absentEmpId ?? "");
  const [leaveCode, setLeaveCode] = useState(initial?.leaveCode ?? "");
  const [subId, setSubId] = useState<number | "">(initial?.subId ?? "");
  const [subWage, setSubWage] = useState(String(initial?.subWage ?? ""));
  const [travel, setTravel] = useState(String(initial?.travelCost ?? ""));
  const [other, setOther] = useState(String(initial?.otherPenalty ?? ""));
  const [subFilter, setSubFilter] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  const customer = data.customers.find((c) => c.id === customerId);
  const tor = customer?.tors.find((t) => t.id === torId);
  const emps = useMemo(() => data.employees.filter((e) => e.torId === torId), [data.employees, torId]);
  const emp = emps.find((e) => e.id === empId);
  const leave = data.leaveTypes.find((l) => l.code === leaveCode);
  const subs = data.substitutes.filter(
    (s) => !subFilter || s.name.includes(subFilter) || s.code.includes(subFilter) || s.id === subId,
  );

  useEffect(() => {
    if (customer && customer.tors.length === 1 && torId === "") setTorId(customer.tors[0].id);
  }, [customer, torId]);

  // ล้างฟอร์มหลังบันทึกรายการใหม่สำเร็จ (เก็บหน่วยงานไว้ให้กรอกต่อ)
  useEffect(() => {
    if (state.seq && !initial?.id) {
      setEmpId("");
      setLeaveCode("");
      setSubId("");
      setSubWage("");
      setTravel("");
      setOther("");
      setSubFilter("");
    }
  }, [state.seq, initial?.id]);

  const calc =
    leave && tor && customer
      ? calculate({
          group: leave.group as LeaveGroup,
          employeeSalary: emp && !NO_EMP.includes(leave.code) ? emp.salary : null,
          torSalaryRate: tor.salaryRate,
          employeePenalty: emp && !NO_EMP.includes(leave.code) ? emp.penalty : null,
          customerPenaltyPerDay: customer.penalty,
          hasSubstitute: subId !== "",
          subWage: Number(subWage) || 0,
          travelCost: Number(travel) || 0,
          otherPenalty: Number(other) || 0,
        })
      : null;

  return (
    <form ref={formRef} action={action} className="card">
      {state.error && <div className="alert err">{state.error}</div>}
      {state.ok && <div className="alert ok">{state.ok}</div>}
      <input type="hidden" name="id" value={initial?.id ?? ""} />
      <input type="hidden" name="workDate" value={date} />
      <div className="row">
        <label>
          หน่วยงาน
          <select
            value={customerId}
            onChange={(e) => {
              setCustomerId(e.target.value ? Number(e.target.value) : "");
              setTorId("");
              setEmpId("");
            }}
            required
          >
            <option value="">— เลือก —</option>
            {data.customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.company})
              </option>
            ))}
          </select>
        </label>
        <label>
          ตำแหน่ง
          <select name="torId" value={torId} onChange={(e) => { setTorId(e.target.value ? Number(e.target.value) : ""); setEmpId(""); }} required>
            <option value="">— เลือก —</option>
            {customer?.tors.map((t) => (
              <option key={t.id} value={t.id}>{t.label}</option>
            ))}
          </select>
        </label>
        <label>
          ประเภทการลา
          <select name="leaveCode" value={leaveCode} onChange={(e) => setLeaveCode(e.target.value)} required>
            <option value="">— เลือก —</option>
            {(["A", "B1", "B2", "B3", "C"] as LeaveGroup[]).map((g) => (
              <optgroup key={g} label={`${g} ${LEAVE_GROUPS[g]}`}>
                {data.leaveTypes.filter((l) => l.group === g).map((l) => (
                  <option key={l.code} value={l.code}>{l.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label style={{ minWidth: 260 }}>
          ผู้ลา
          <select name="absentEmpId" value={empId} onChange={(e) => setEmpId(e.target.value ? Number(e.target.value) : "")} disabled={!torId}>
            <option value="">{leave && NO_EMP.includes(leave.code) ? "— ไม่มีผู้ลา (ตำแหน่งว่าง/ใหม่) —" : "— เลือก —"}</option>
            {emps.map((e) => (
              <option key={e.id} value={e.id}>
                {e.code} {e.nameTh}{e.status !== "ทำงาน" ? ` (${e.status})` : ""}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <label>
          ค้นหาผู้แทน
          <input value={subFilter} onChange={(e) => setSubFilter(e.target.value)} placeholder="ชื่อหรือรหัส" style={{ width: 130 }} />
        </label>
        <label style={{ minWidth: 240 }}>
          ผู้แทน (ว่าง = ขาดส่ง)
          <select
            name="subId"
            value={subId}
            onChange={(e) => {
              const id = e.target.value ? Number(e.target.value) : "";
              setSubId(id);
              const s = data.substitutes.find((x) => x.id === id);
              if (s && !initial?.id) {
                setSubWage(s.defaultWage ? String(s.defaultWage) : "");
                setTravel(s.defaultTravel ? String(s.defaultTravel) : "");
              }
            }}
          >
            <option value="">— ไม่มีคนแทน (ขาดส่ง) —</option>
            {subs.map((s) => (
              <option key={s.id} value={s.id}>{s.code} {s.name} · {s.type}</option>
            ))}
          </select>
        </label>
        <label>
          ค่าแทนงาน
          <input name="subWage" type="number" min="0" value={subWage} onChange={(e) => setSubWage(e.target.value)} disabled={subId === ""} style={{ width: 100 }} />
        </label>
        <label>
          ค่าเดินทาง
          <input name="travelCost" type="number" min="0" value={travel} onChange={(e) => setTravel(e.target.value)} disabled={subId === ""} style={{ width: 100 }} />
        </label>
        <label>
          ค่าปรับอื่นๆ (B3)
          <input name="otherPenalty" type="number" min="0" value={other} onChange={(e) => setOther(e.target.value)} disabled={leave?.group !== "B3"} style={{ width: 100 }} />
        </label>
        <label style={{ flex: 1, minWidth: 180 }}>
          หมายเหตุ
          <input name="remark" defaultValue={initial?.remark ?? ""} key={state.seq ?? 0} />
        </label>
      </div>
      {calc && (
        <div className="row" style={{ marginTop: 12, gap: 20, fontSize: 14 }}>
          <span>กลุ่ม <b>{leave!.group}</b></span>
          <span>เงินเดือนฐาน {calc.salarySnapshot.toLocaleString()} (วันละ {calc.dailyRate.toLocaleString()})</span>
          <span>หักค่าแรง <b>{calc.wageDeduct.toLocaleString()}</b></span>
          <span>ค่าปรับหักผู้ลา <b>{(calc.contractPenalty + calc.otherPenalty).toLocaleString()}</b></span>
          <span>ลูกค้าปรับบริษัท <b>{calc.customerPenalty.toLocaleString()}</b></span>
          <span>ส่วนต่าง <b className={calc.costDiff < 0 ? "neg" : "pos"}>{calc.costDiff.toLocaleString()}</b></span>
        </div>
      )}
      <div style={{ marginTop: 14 }}>
        <button disabled={pending}>{initial?.id ? "บันทึกการแก้ไข" : "เพิ่มรายการ"}</button>
      </div>
    </form>
  );
}
