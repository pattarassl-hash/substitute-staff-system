import type { Table } from "@/lib/reports";
import Money from "./Money";

export default function ReportTable({ t }: { t: Table }) {
  if (!t.columns.length) return <p className="muted">{t.title}</p>;
  const cell = (c: Table["columns"][number], v: string | number | null | undefined) =>
    c.num ? <Money v={v == null || v === "" ? null : Number(v)} sign={c.sign} /> : v;
  return (
    <div className="scroll">
      <table className="grid">
        <thead>
          <tr>{t.columns.map((c) => <th key={c.key} className={c.num ? "num" : ""}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {t.rows.map((r, i) => (
            <tr key={i} className={String(r[t.columns[0].key] ?? "").startsWith("รวม") ? "total" : ""}>
              {t.columns.map((c) => <td key={c.key} className={c.num ? "num" : ""}>{cell(c, r[c.key])}</td>)}
            </tr>
          ))}
          {t.rows.length === 0 && (
            <tr><td colSpan={t.columns.length} className="muted">ไม่มีข้อมูล</td></tr>
          )}
          {t.totals && t.rows.length > 0 && (
            <tr className="total">{t.columns.map((c) => <td key={c.key} className={c.num ? "num" : ""}>{cell(c, t.totals![c.key])}</td>)}</tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
