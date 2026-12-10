import { build005, REPORT_GROUPS } from "@/lib/report005";
import { todayISO } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ month?: string; group?: string }> }) {
  const sp = await searchParams;
  const month = sp.month || todayISO().slice(0, 7);
  const group = REPORT_GROUPS.includes(sp.group as (typeof REPORT_GROUPS)[number]) ? sp.group! : "ธุรการ";
  const sheets = await build005(month, group);
  return (
    <>
      <h1>รายงาน 005</h1>
      <form className="card row">
        <label>เดือน<input type="month" name="month" defaultValue={month} /></label>
        <label>ชุดตำแหน่ง
          <select name="group" defaultValue={group}>
            {REPORT_GROUPS.map((g) => <option key={g}>{g}</option>)}
          </select>
        </label>
        <button>แสดง</button>
        <a className="btn secondary" href={`/api/report005?month=${month}&group=${encodeURIComponent(group)}`}>Export Excel (โครงเดียวกับไฟล์ 005 เดิม)</a>
      </form>
      <p className="muted">เข้าจริง = (TOR − ชะลอการจ้าง) − รายการทั้งหมดของวัน · แทน = รายการที่มีผู้แทน · ขาด = รายการที่ไม่มีผู้แทน · วันที่ยังไม่ถึงเว้นว่าง</p>
      {sheets.map((sh) => {
        const tot = (k: "present" | "sb" | "absent", row: (typeof sh.rows)[number]) => row.days.reduce((a, d) => a + (d ? d[k] : 0), 0);
        return (
          <div key={sh.companyCode} className="card">
            <h2 style={{ marginTop: 0 }}>{sh.companyCode} · {sh.title}</h2>
            {sh.rows.length === 0 ? <p className="muted">ไม่มีหน่วยงานในชุดนี้</p> : (
              <div className="scroll">
                <table className="grid">
                  <thead>
                    <tr>
                      <th>ที่</th><th>หน่วยงาน</th><th className="num">TOR</th><th className="num">จ้างจริง</th>
                      {sh.rows[0].days.map((_, i) => <th key={i} className="num">{i + 1}</th>)}
                      <th className="num">เข้าจริง</th><th className="num">SB</th><th className="num">ขาด</th><th className="num">ปฏิบัติงาน%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sh.rows.map((r) => {
                      const [p, s, a] = [tot("present", r), tot("sb", r), tot("absent", r)];
                      return (
                        <tr key={r.torId}>
                          <td>{r.seq}</td><td>{r.label}</td><td className="num">{r.tor}</td><td className="num">{r.base}</td>
                          {r.days.map((d, i) => (
                            <td key={i} className="num" style={{ fontSize: 12 }}>
                              {d ? <>{d.present}{(d.sb || d.absent) ? <><br /><span className="pos">{d.sb}</span>/<span className="neg">{d.absent}</span></> : null}</> : ""}
                            </td>
                          ))}
                          <td className="num">{p.toLocaleString()}</td><td className="num">{s}</td><td className="num">{a}</td>
                          <td className="num">{p + s + a ? ((p / (p + s + a)) * 100).toFixed(2) : ""}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}
      <p className="muted">ในตาราง: บรรทัดบน = เข้าจริง, บรรทัดล่าง = แทน/ขาด (แสดงเฉพาะวันที่มีรายการ)</p>
    </>
  );
}
