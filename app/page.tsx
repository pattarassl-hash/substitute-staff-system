import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { daysBetween, fmtThaiMonth, monthRange, parseISODate, todayISO, TH_MONTHS_SHORT } from "@/lib/dates";
import { syncAllPositions } from "@/lib/positions";

export const dynamic = "force-dynamic";

function Bars({ items, unit = "", hrefOf }: { items: { label: string; value: number; sub?: string; href?: string }[]; unit?: string; hrefOf?: boolean }) {
  const max = Math.max(1, ...items.map((i) => Math.abs(i.value)));
  return (
    <div className="bars">
      {items.map((i) => (
        <div className="bar" key={i.label}>
          <span title={i.label} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {hrefOf && i.href ? <a href={i.href}>{i.label}</a> : i.label}
          </span>
          <div className="track"><div className={`fill ${i.value < 0 ? "neg" : ""}`} style={{ width: `${(Math.abs(i.value) / max) * 100}%` }} /></div>
          <span className="num" style={{ textAlign: "right" }}>{i.value.toLocaleString()}{unit}{i.sub ? <span className="muted"> {i.sub}</span> : null}</span>
        </div>
      ))}
      {items.length === 0 && <p className="muted">ไม่มีข้อมูล</p>}
    </div>
  );
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ month?: string; company?: string; customerId?: string }> }) {
  const sp = await searchParams;
  const month = sp.month || todayISO().slice(0, 7);
  const { start, end, year, month: m, days } = monthRange(month);
  await syncAllPositions(prisma); // อัปเดตอัตราที่ลาออกครบ 30 วัน
  const scope: Prisma.SubstitutionWhereInput = {};
  if (sp.company) scope.customer = { company: { code: sp.company } };
  if (sp.customerId) scope.customerId = Number(sp.customerId);
  const where = { ...scope, workDate: { gte: start, lt: end } };

  const [customers, rows, pending, locked, paid, vacant] = await Promise.all([
    prisma.customer.findMany({ orderBy: { shortName: "asc" } }),
    prisma.substitution.findMany({ where, include: { tor: true, sub: true, leaveType: true } }),
    prisma.substitution.aggregate({ where: { ...scope, claimStatus: "ยังไม่เบิก" }, _count: { _all: true }, _sum: { subWage: true, travelCost: true } }),
    prisma.substitution.aggregate({ where: { ...where, claimStatus: "อยู่ในรอบเบิก" }, _count: { _all: true }, _sum: { subWage: true, travelCost: true } }),
    prisma.substitution.aggregate({ where: { ...where, claimStatus: "เบิกแล้ว" }, _count: { _all: true }, _sum: { subWage: true, travelCost: true } }),
    prisma.position.findMany({
      where: { status: "ว่าง", tor: { customer: { ...(sp.company ? { company: { code: sp.company } } : {}), ...(sp.customerId ? { id: Number(sp.customerId) } : {}) } } },
      include: { tor: true },
    }),
  ]);

  const total = rows.length;
  const sb = rows.filter((r) => r.subId).length;
  const paidOut = rows.reduce((a, r) => a + r.subWage + r.travelCost, 0);
  const deducted = rows.reduce((a, r) => a + r.wageDeduct + r.contractPenalty + r.otherPenalty, 0);
  const burden = rows.reduce((a, r) => a + (r.costDiff < 0 ? r.costDiff : 0), 0);
  const today = parseISODate(todayISO())!;
  const vacantDays = vacant.reduce((a, p) => a + (p.vacantFrom ? Math.max(0, daysBetween(p.vacantFrom, today)) : 0), 0);
  const sumOf = (x: { _sum: { subWage: number | null; travelCost: number | null } }) => (x._sum.subWage ?? 0) + (x._sum.travelCost ?? 0);
  const qs = (extra: Record<string, string>) => new URLSearchParams({ from: `${month}-01`, to: `${month}-${String(days).padStart(2, "0")}`, ...(sp.company ? { company: sp.company } : {}), ...(sp.customerId ? { customerId: sp.customerId } : {}), ...extra }).toString();

  // รายวัน
  const daily = Array.from({ length: days }, (_, i) => ({ sb: 0, absent: 0, day: i + 1 }));
  for (const r of rows) daily[r.workDate.getUTCDate() - 1][r.subId ? "sb" : "absent"]++;
  const maxDaily = Math.max(1, ...daily.map((d) => d.sb + d.absent));

  // ตามหน่วยงาน
  const byUnit = new Map<string, { count: number; diff: number; customerId: number }>();
  for (const r of rows) {
    const u = byUnit.get(r.tor.rowLabel) ?? { count: 0, diff: 0, customerId: r.customerId };
    u.count++;
    u.diff += r.costDiff;
    byUnit.set(r.tor.rowLabel, u);
  }
  const units = [...byUnit.entries()].sort((a, b) => b[1].count - a[1].count);

  // ตามกลุ่มการลา
  const groups = ["A", "B1", "B2", "B3", "C"].map((g) => ({ label: g, value: rows.filter((r) => r.leaveType.group === g).length, href: `/entries/search?${qs({ group: g })}` }));

  // ผู้แทน 10 อันดับ
  const bySub = new Map<string, { days: number; baht: number; id: number }>();
  for (const r of rows) {
    if (!r.sub) continue;
    const s = bySub.get(r.sub.name) ?? { days: 0, baht: 0, id: r.sub.id };
    s.days++;
    s.baht += r.subWage + r.travelCost;
    bySub.set(r.sub.name, s);
  }
  const topSubs = [...bySub.entries()].sort((a, b) => b[1].days - a[1].days).slice(0, 10);

  // จ่าย vs หัก 6 เดือนย้อนหลัง
  const sixStart = new Date(Date.UTC(year, m - 6, 1));
  const hist = await prisma.substitution.findMany({
    where: { ...scope, workDate: { gte: sixStart, lt: end } },
    select: { workDate: true, subWage: true, travelCost: true, wageDeduct: true, contractPenalty: true, otherPenalty: true },
  });
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(year, m - 6 + i, 1));
    return { key: `${d.getUTCFullYear()}-${d.getUTCMonth()}`, label: `${TH_MONTHS_SHORT[d.getUTCMonth()]} ${String(d.getUTCFullYear() + 543).slice(2)}`, paid: 0, ded: 0 };
  });
  for (const h of hist) {
    const mm = months.find((x) => x.key === `${h.workDate.getUTCFullYear()}-${h.workDate.getUTCMonth()}`);
    if (!mm) continue;
    mm.paid += h.subWage + h.travelCost;
    mm.ded += h.wageDeduct + h.contractPenalty + h.otherPenalty;
  }
  const maxM = Math.max(1, ...months.flatMap((x) => [x.paid, x.ded]));

  return (
    <>
      <h1>Dashboard · {fmtThaiMonth(year, m)}</h1>
      <form className="card row">
        <label>เดือน<input type="month" name="month" defaultValue={month} /></label>
        <label>สังกัด<select name="company" defaultValue={sp.company ?? ""}><option value="">ทั้งหมด</option><option>SPE</option><option>PNC</option></select></label>
        <label>หน่วยงาน<select name="customerId" defaultValue={sp.customerId ?? ""}><option value="">ทั้งหมด</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.shortName}</option>)}</select></label>
        <button>แสดง</button>
      </form>

      <div className="kpis">
        <a className="kpi" href={`/entries/search?${qs({})}`}><div className="s">รายการทดแทนเดือนนี้</div><div className="v">{total.toLocaleString()}</div><div className="s">SB {sb} · ขาดส่ง {total - sb}</div></a>
        <div className="kpi"><div className="s">อัตราขาดส่ง</div><div className="v">{total ? (((total - sb) / total) * 100).toFixed(1) : "0.0"}%</div></div>
        <div className="kpi"><div className="s">ค่าแทนงานจ่ายไป</div><div className="v">{paidOut.toLocaleString()}</div><div className="s">ค่าจ้าง + ค่าเดินทาง</div></div>
        <div className="kpi"><div className="s">ยอดหักผู้ลา</div><div className="v">{deducted.toLocaleString()}</div><div className="s">หักค่าแรง + ค่าปรับ</div></div>
        <a className="kpi" href={`/reports/cost?${qs({})}`}><div className="s">ต้นทุนส่วนต่างที่บริษัทแบกรับ</div><div className="v neg">{burden.toLocaleString()}</div><div className="s">รวมส่วนต่างที่ติดลบ</div></a>
        <a className="kpi" href={`/entries/search?${qs({ status: "ยังไม่เบิก", from: "2000-01-01" })}`}><div className="s">ยอดรอเบิก (ทุกเดือน)</div><div className="v">{sumOf(pending).toLocaleString()}</div><div className="s">{pending._count._all} รายการ</div></a>
        <div className="kpi"><div className="s">อยู่ในรอบเบิก / เบิกแล้ว</div><div className="v">{sumOf(locked).toLocaleString()} / {sumOf(paid).toLocaleString()}</div><div className="s">{locked._count._all} / {paid._count._all} รายการ</div></div>
        <div className="kpi"><div className="s">ตำแหน่งว่างคงค้าง</div><div className="v">{vacant.length}</div><div className="s">รวม {vacantDays.toLocaleString()} วันที่ว่าง</div></div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>จำนวนรายการทดแทนรายวัน <span className="muted" style={{ fontSize: 13 }}>■ SB &nbsp;<span className="neg">■</span> ขาดส่ง</span></h2>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 3, height: 140 }}>
          {daily.map((d) => (
            <a key={d.day} href={`/entries?date=${month}-${String(d.day).padStart(2, "0")}`} title={`${d.day}: SB ${d.sb} ขาด ${d.absent}`} style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "flex-end", height: "100%" }}>
              <div style={{ background: "var(--danger)", height: `${(d.absent / maxDaily) * 120}px` }} />
              <div style={{ background: "var(--brand)", height: `${(d.sb / maxDaily) * 120}px` }} />
              <div style={{ fontSize: 10, textAlign: "center", color: "var(--muted)" }}>{d.day}</div>
            </a>
          ))}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(420px, 1fr))", gap: 16 }}>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>รายการตามหน่วยงาน</h2>
          <Bars hrefOf items={units.map(([label, u]) => ({ label, value: u.count, href: `/entries/search?${qs({ customerId: String(u.customerId) })}` }))} />
          <h2>ต้นทุนส่วนต่างตามหน่วยงาน</h2>
          <Bars items={[...units].sort((a, b) => a[1].diff - b[1].diff).map(([label, u]) => ({ label, value: u.diff }))} />
        </div>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>สัดส่วนตามกลุ่มประเภทการลา</h2>
          <Bars hrefOf items={groups} />
          <h2>ผู้แทนที่ไปแทนมากที่สุด 10 อันดับ</h2>
          <Bars hrefOf items={topSubs.map(([label, s]) => ({ label, value: s.days, sub: `วัน · ${s.baht.toLocaleString()} บ.`, href: `/reports/person?${qs({ subId: String(s.id) })}` }))} />
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>ค่าแทนงานจ่าย เทียบยอดหักผู้ลา รายเดือน <span className="muted" style={{ fontSize: 13 }}>■ จ่าย &nbsp;<span style={{ color: "#8aa9d8" }}>■</span> หัก</span></h2>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 24, height: 160 }}>
          {months.map((x) => (
            <div key={x.key} style={{ flex: 1, textAlign: "center" }}>
              <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 4, height: 130 }}>
                <div title={`จ่าย ${x.paid.toLocaleString()}`} style={{ width: 22, background: "var(--brand)", height: `${(x.paid / maxM) * 130}px` }} />
                <div title={`หัก ${x.ded.toLocaleString()}`} style={{ width: 22, background: "#8aa9d8", height: `${(x.ded / maxM) * 130}px` }} />
              </div>
              <div className="muted" style={{ fontSize: 12 }}>{x.label}</div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
