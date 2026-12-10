import { prisma } from "@/lib/db";
import type { ImportPreview } from "@/lib/importEmployees";
import { COLUMNS } from "@/lib/importEmployees";
import { cancelImportAction, confirmAction } from "./actions";
import UploadForm from "@/components/UploadForm";

export const dynamic = "force-dynamic";

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ log?: string }> }) {
  const sp = await searchParams;
  const log = sp.log ? await prisma.importLog.findUnique({ where: { id: Number(sp.log) } }) : null;
  const history = await prisma.importLog.findMany({ orderBy: { createdAt: "desc" }, take: 10, select: { id: true, fileName: true, status: true, createdAt: true, summary: true } });
  const p = log?.payload as unknown as ImportPreview | undefined;

  return (
    <>
      <h1>Import ฐานพนักงาน</h1>
      <p className="muted">คอลัมน์ที่ต้องมี: {Object.values(COLUMNS).join(" · ")} · จับคู่ด้วยรหัสพนักงาน ข้อมูลเดิมที่ไม่ตรงจะไม่ถูกทับ จนกว่าจะติ๊กยืนยันทีละคน</p>
      <UploadForm />

      {log && p && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>ผลตรวจไฟล์ {p.fileName} · {log.status === "applied" ? "นำเข้าแล้ว" : log.status === "cancelled" ? "ยกเลิกแล้ว" : "รอยืนยัน"}</h2>
          {log.status === "applied" && <div className="alert ok">นำเข้าเรียบร้อย: {JSON.stringify(log.summary)}</div>}
          <div className="kpis">
            <div className="kpi"><div className="s">แถวในไฟล์</div><div className="v">{p.totalRows}</div></div>
            <div className="kpi"><div className="s">พนักงานใหม่</div><div className="v pos">{p.newRows.length}</div></div>
            <div className="kpi"><div className="s">ข้อมูลไม่ตรงของเดิม</div><div className="v" style={{ color: "var(--warn)" }}>{p.changed.length}</div></div>
            <div className="kpi"><div className="s">ตรงกับของเดิม</div><div className="v">{p.unchanged}</div></div>
            <div className="kpi"><div className="s">แถวที่ข้าม/ผิด</div><div className="v neg">{p.errors.length}</div></div>
            <div className="kpi"><div className="s">อยู่ในระบบแต่ไม่มีในไฟล์</div><div className="v">{p.missingInFile}</div></div>
          </div>

          {p.newUnits.length > 0 && (
            <div className="alert warn">หน่วยงานใหม่ {p.newUnits.length} แห่งจะถูกสร้าง: {p.newUnits.map((u) => `${u.unitTh} (${u.company}, ค่าปรับ ${u.penalty})`).join(" · ")} · หลังนำเข้าให้ตั้งอัตราเงินเดือนและชื่อแถว 005 ที่หน้า หน่วยงานและ TOR</div>
          )}

          <h2>เทียบจำนวนพนักงานกับ TOR</h2>
          <table className="grid">
            <thead><tr><th>หน่วยงาน</th><th>ตำแหน่ง</th><th className="num">TOR</th><th className="num">พนักงานหลังนำเข้า</th><th>ผล</th></tr></thead>
            <tbody>
              {p.torCheck.map((t) => (
                <tr key={t.unitTh + t.positionTh}>
                  <td>{t.unitTh}</td><td>{t.positionTh}</td><td className="num">{t.torCount ?? "-"}</td><td className="num">{t.headcount}</td>
                  <td className={t.result.startsWith("เกิน") ? "neg" : ""}>{t.result}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <form action={confirmAction}>
            <input type="hidden" name="logId" value={log.id} />
            {p.changed.length > 0 && (
              <>
                <h2>ข้อมูลไม่ตรงกับในระบบ (ติ๊กเพื่อยืนยันให้แก้)</h2>
                <table className="grid">
                  <thead><tr><th>แก้</th><th>รหัส</th><th>ชื่อ</th><th>ฟิลด์</th><th>ในระบบ</th><th>ในไฟล์</th></tr></thead>
                  <tbody>
                    {p.changed.map((c) => (
                      <tr key={c.row.code}>
                        <td><input type="checkbox" name="approve" value={c.row.code} disabled={log.status !== "preview"} /></td>
                        <td>{c.row.code}</td><td>{c.row.nameTh}</td>
                        <td>{c.diffs.map((d) => <div key={d.field}>{d.label}</div>)}</td>
                        <td>{c.diffs.map((d) => <div key={d.field} className="neg">{d.old || "—"}</div>)}</td>
                        <td>{c.diffs.map((d) => <div key={d.field} className="pos">{d.new || "—"}</div>)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
            {p.errors.length > 0 && (
              <details style={{ marginTop: 14 }}>
                <summary>แถวที่ข้าม {p.errors.length} แถว</summary>
                <table className="grid">
                  <thead><tr><th>แถว</th><th>รหัส</th><th>ปัญหา</th></tr></thead>
                  <tbody>{p.errors.map((e) => <tr key={e.rowNo}><td>{e.rowNo}</td><td>{e.code}</td><td>{e.message}</td></tr>)}</tbody>
                </table>
              </details>
            )}
            {p.newRows.length > 0 && (
              <details style={{ marginTop: 14 }}>
                <summary>พนักงานใหม่ {p.newRows.length} คน</summary>
                <table className="grid">
                  <thead><tr><th>รหัส</th><th>ชื่อ</th><th>หน่วยงาน</th><th>ตำแหน่ง</th><th className="num">เงินเดือน</th><th className="num">ค่าปรับ</th></tr></thead>
                  <tbody>{p.newRows.map((r) => <tr key={r.code}><td>{r.code}</td><td>{r.nameTh}</td><td>{r.unitTh}</td><td>{r.positionTh}</td><td className="num">{r.salary.toLocaleString()}</td><td className="num">{r.penalty}</td></tr>)}</tbody>
                </table>
              </details>
            )}
            {log.status === "preview" && (
              <div className="toolbar" style={{ marginTop: 16 }}>
                <button>ยืนยันนำเข้า</button>
                <button formAction={cancelImportAction} className="secondary">ยกเลิก</button>
              </div>
            )}
          </form>
        </div>
      )}

      <h2>ประวัติการนำเข้า</h2>
      <table className="grid">
        <thead><tr><th>เวลา</th><th>ไฟล์</th><th>สถานะ</th><th>สรุป</th></tr></thead>
        <tbody>
          {history.map((h) => (
            <tr key={h.id}>
              <td><a href={`/import?log=${h.id}`}>{h.createdAt.toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}</a></td>
              <td>{h.fileName}</td><td>{h.status}</td><td className="muted">{JSON.stringify(h.summary)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
