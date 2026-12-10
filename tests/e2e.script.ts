// ทดสอบทั้งระบบกับฐานข้อมูลจริง (ต้อง Import ไฟล์พนักงานก่อน): npx tsx --conditions=react-server tests/e2e.script.ts
// ใช้กับฐานข้อมูลทดสอบเท่านั้น สคริปต์นี้สร้างผู้แทนรหัส T1–T10 และรายการทดสอบ
import { prisma } from "../lib/db";
import { saveEntry } from "../lib/entries";
import { createBatch, markBatchPaid, cancelBatch, claimableWhere } from "../lib/claims";
import { build005 } from "../lib/report005";
import { parseISODate } from "../lib/dates";
import assert from "node:assert/strict";

(async () => {
  for (let i = 1; i <= 10; i++) {
    await prisma.substitute.upsert({ where: { code: `T${i}` }, update: {}, create: { code: `T${i}`, name: `ทดสอบ ผู้แทน${i}`, type: i % 2 ? "On call" : "กองกลาง-แมส", defaultWage: 500, accountNo: i === 1 ? "123-4-56789-0" : null, bankName: i===1?"กสิกรไทย":null } });
  }
  const subs = await prisma.substitute.findMany({ where: { code: { startsWith: "T" } }, orderBy: { id: "asc" } });
  const gsb = await prisma.tor.findFirstOrThrow({ where: { rowLabel: "ธ.ออมสิน" } });
  const emps = await prisma.employee.findMany({ where: { torId: gsb.id }, orderBy: { code: "asc" }, take: 12 });
  const date = "2026-12-09";
  const codes = ["VACATION", "PERSONAL", "ABSENT", "ABSENT", "PENALTY", "SICK_PAID", "SICK_PAID", "SICK_PAID", "SICK_PAID", "SICK_PAID"];
  for (let i = 0; i < 10; i++) {
    const r = await saveEntry({ workDate: date, torId: gsb.id, absentEmpId: emps[i].id, leaveCode: codes[i], subId: i === 3 ? null : subs[i].id, subWage: 500, travelCost: i === 0 ? 50 : 0, otherPenalty: i === 4 ? 200 : 0, remark: null }, "tester");
    assert.ok(!r.error, r.error);
  }
  // duplicate substitute same day
  let r = await saveEntry({ workDate: date, torId: gsb.id, absentEmpId: emps[10].id, leaveCode: "VACATION", subId: subs[0].id, subWage: 500, travelCost: 0, otherPenalty: 0, remark: null }, "t");
  assert.match(r.error!, /1 คนแทนได้ 1 ตำแหน่ง/);
  r = await saveEntry({ workDate: date, torId: gsb.id, absentEmpId: emps[0].id, leaveCode: "VACATION", subId: null, subWage: 0, travelCost: 0, otherPenalty: 0, remark: null }, "t");
  assert.match(r.error!, /ผู้ลาคนนี้มีรายการ/);
  r = await saveEntry({ workDate: "2026-12-08", torId: gsb.id, absentEmpId: emps[1].id, leaveCode: "PENALTY", subId: null, subWage: 0, travelCost: 0, otherPenalty: 0, remark: null }, "t");
  assert.match(r.error!, /B3/);

  const rows = await prisma.substitution.findMany({ where: { workDate: parseISODate(date)! }, orderBy: { jobId: "asc" } });
  console.log(rows.map((x) => `${x.jobId} ${x.leaveCode} sub=${x.subId ? 1 : 0} ded=${x.wageDeduct} pen=${x.contractPenalty}+${x.otherPenalty} cust=${x.customerPenalty} diff=${x.costDiff} ${x.claimStatus}`).join("\n"));

  // 005
  const sheets = await build005("2026-12", "พขร.");
  const spe = sheets.find((s) => s.companyCode === "SPE")!;
  const row = spe.rows.find((x) => x.torId === gsb.id)!;
  console.log("005 day9", row.days[8], "day8", row.days[7]);
  assert.deepEqual(row.days[8], { present: 48, sb: 9, absent: 1 });

  // claims
  const claimable = await prisma.substitution.findMany({ where: claimableWhere("SPE", parseISODate("2026-12-01")!, parseISODate("2026-12-31")!) });
  assert.equal(claimable.length, 9);
  const ids = claimable.map((c) => c.id);
  const b1 = await createBatch({ companyCode: "SPE", ids: ids.slice(0, 5), claimant: "tester", claimDate: parseISODate("2026-12-10")!, dueDate: parseISODate("2026-12-13")!, remark: null });
  assert.ok(b1.batchId, b1.error);
  const again = await createBatch({ companyCode: "SPE", ids: ids.slice(0, 2), claimant: "x", claimDate: parseISODate("2026-12-10")!, dueDate: null, remark: null });
  assert.ok(again.error, "should refuse double claim");
  console.log("double-claim refused:", again.error);
  const pnc = await createBatch({ companyCode: "PNC", ids: ids.slice(5), claimant: "x", claimDate: parseISODate("2026-12-10")!, dueDate: null, remark: null });
  assert.ok(pnc.error, "PNC must not take SPE items");
  // edit locked
  const locked = await prisma.substitution.findFirstOrThrow({ where: { id: ids[0] } });
  r = await saveEntry({ id: locked.id, workDate: date, torId: gsb.id, absentEmpId: locked.absentEmpId, leaveCode: locked.leaveCode, subId: locked.subId, subWage: 999, travelCost: 0, otherPenalty: 0, remark: null }, "t");
  assert.match(r.error!, /แก้ไขไม่ได้/);
  // cancel then recreate then pay
  await cancelBatch(b1.batchId!, "ทดสอบ", "tester");
  assert.equal(await prisma.substitution.count({ where: { id: { in: ids }, claimStatus: "ยังไม่เบิก" } }), 9);
  const b2 = await createBatch({ companyCode: "SPE", ids, claimant: "tester", claimDate: parseISODate("2026-12-10")!, dueDate: parseISODate("2026-12-13")!, remark: null });
  assert.ok(b2.batchId, b2.error);
  const vs = await prisma.claimVoucher.findMany({ where: { batchId: b2.batchId } });
  console.log("vouchers", vs.length, "total", vs.reduce((a, v) => a + v.total, 0));
  await markBatchPaid(b2.batchId!, parseISODate("2026-12-10")!);
  assert.equal(await prisma.substitution.count({ where: { id: { in: ids }, claimStatus: "เบิกแล้ว" } }), 9);
  await assert.rejects(() => cancelBatch(b2.batchId!, "x", "t"));

  // resign 30 days → vacant
  r = await saveEntry({ workDate: "2026-11-01", torId: gsb.id, absentEmpId: emps[11].id, leaveCode: "RESIGN", subId: null, subWage: 0, travelCost: 0, otherPenalty: 0, remark: null }, "t");
  assert.ok(!r.error, r.error);
  r = await saveEntry({ workDate: "2026-12-05", torId: gsb.id, absentEmpId: emps[11].id, leaveCode: "RESIGN", subId: subs[0].id, subWage: 500, travelCost: 0, otherPenalty: 0, remark: null }, "t");
  console.log("resign>30:", r);
  const pos = await prisma.position.groupBy({ by: ["status"], where: { torId: gsb.id }, _count: true });
  console.log(pos);
  console.log("E2E OK");
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
