import { test } from "node:test";
import assert from "node:assert/strict";
import { day005 } from "../lib/report005";

test("ตัวอย่าง ธ.ออมสิน TOR 58 รายการ 10 มีคนแทน 9 → 48/9/1", () => {
  assert.deepEqual(day005(58, 10, 9), { present: 48, sb: 9, absent: 1 });
});

test("วันที่ไม่มีรายการ เข้าจริง = TOR", () => {
  assert.deepEqual(day005(365, 0, 0), { present: 365, sb: 0, absent: 0 });
});

test("ชะลอการจ้างไม่นับ: base = TOR − ชะลอ", () => {
  const r = day005(58 - 3, 2, 1);
  assert.equal(r.present + r.sb + r.absent, 55);
});
