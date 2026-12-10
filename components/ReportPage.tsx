import { prisma } from "@/lib/db";
import { REPORTS, type Params } from "@/lib/reports";
import { todayISO } from "@/lib/dates";
import ReportTable from "./ReportTable";
import PrintButton from "./PrintButton";

type Filter = "range" | "date" | "company" | "customer" | "sub" | "emp" | "status" | "group" | "jobId";

export default async function ReportPage({
  report, heading, filters, params, note,
}: { report: string; heading: string; filters: Filter[]; params: Params; note?: string }) {
  const has = (f: Filter) => filters.includes(f);
  const [customers, subs, emps] = await Promise.all([
    has("customer") ? prisma.customer.findMany({ orderBy: { shortName: "asc" } }) : [],
    has("sub") ? prisma.substitute.findMany({ orderBy: { name: "asc" } }) : [],
    has("emp") ? prisma.employee.findMany({ orderBy: { nameTh: "asc" }, select: { id: true, code: true, nameTh: true } }) : [],
  ]);
  const p: Params = {
    from: params.from ?? todayISO().slice(0, 8) + "01",
    to: params.to ?? todayISO(),
    date: params.date ?? todayISO(),
    ...Object.fromEntries(Object.entries(params).filter(([, v]) => v)),
  };
  const t = await REPORTS[report](p);
  const qs = new URLSearchParams({ ...(p as Record<string, string>), report }).toString();

  return (
    <>
      <h1>{heading}</h1>
      {note && <p className="muted">{note}</p>}
      <form className="card row no-print">
        {has("range") && (
          <>
            <label>ตั้งแต่<input type="date" name="from" defaultValue={p.from} /></label>
            <label>ถึง<input type="date" name="to" defaultValue={p.to} /></label>
          </>
        )}
        {has("date") && <label>วันที่<input type="date" name="date" defaultValue={p.date} /></label>}
        {has("company") && (
          <label>สังกัด
            <select name="company" defaultValue={p.company ?? ""}>
              <option value="">ทั้งหมด</option><option>SPE</option><option>PNC</option>
            </select>
          </label>
        )}
        {has("customer") && (
          <label>หน่วยงาน
            <select name="customerId" defaultValue={p.customerId ?? ""}>
              <option value="">ทั้งหมด</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.shortName}</option>)}
            </select>
          </label>
        )}
        {has("sub") && (
          <label>ผู้แทน
            <select name="subId" defaultValue={p.subId ?? ""}>
              <option value="">{has("emp") ? "—" : "ทั้งหมด"}</option>
              {subs.map((s) => <option key={s.id} value={s.id}>{s.code} {s.name}</option>)}
            </select>
          </label>
        )}
        {has("emp") && (
          <label>หรือพนักงานประจำ
            <select name="empId" defaultValue={p.empId ?? ""}>
              <option value="">—</option>
              {emps.map((e) => <option key={e.id} value={e.id}>{e.code} {e.nameTh}</option>)}
            </select>
          </label>
        )}
        {has("status") && (
          <label>สถานะเบิก
            <select name="status" defaultValue={p.status ?? ""}>
              <option value="">ทั้งหมด</option>
              {["ยังไม่เบิก", "อยู่ในรอบเบิก", "เบิกแล้ว", "ไม่ต้องเบิก"].map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
        )}
        {has("group") && (
          <label>กลุ่มการลา
            <select name="group" defaultValue={p.group ?? ""}>
              <option value="">ทั้งหมด</option>
              {["A", "B1", "B2", "B3", "C"].map((g) => <option key={g}>{g}</option>)}
            </select>
          </label>
        )}
        {has("jobId") && <label>JOB_id<input name="jobId" defaultValue={p.jobId ?? ""} style={{ width: 130 }} /></label>}
        <button>แสดง</button>
        <a className="btn secondary" href={`/api/export?${qs}`}>Export Excel</a>
        <PrintButton />
      </form>
      <h2>{t.title}</h2>
      <ReportTable t={t} />
    </>
  );
}
