import { test } from "node:test";
import assert from "node:assert/strict";
import { calculate, CalcInput } from "../lib/calc";
import { thaiBahtText } from "../lib/thaiBaht";

// ตัวอย่างในเอกสารออกแบบ: ธ.ออมสิน เงินเดือน 11,200 ค่าปรับ 1,500 ผู้แทน 500 บาท
const base: CalcInput = {
  group: "A",
  employeeSalary: 11200,
  torSalaryRate: 11000,
  employeePenalty: 1500,
  customerPenaltyPerDay: 1500,
  hasSubstitute: true,
  subWage: 500,
  travelCost: 0,
  otherPenalty: 0,
};

test("A ลาพักร้อน มีคนแทน = -500", () => {
  const r = calculate(base);
  assert.equal(r.wageDeduct, 0);
  assert.equal(r.costDiff, -500);
});

test("B1 ลากิจ = -127", () => {
  const r = calculate({ ...base, group: "B1" });
  assert.equal(r.wageDeduct, 373);
  assert.equal(r.costDiff, -127);
});

test("B2 ขาดงาน มีคนแทน = -127 (ลูกค้ายังปรับ)", () => {
  const r = calculate({ ...base, group: "B2" });
  assert.equal(r.contractPenalty, 1500);
  assert.equal(r.customerPenalty, 1500);
  assert.equal(r.costDiff, -127);
});

test("B2 ขาดงาน ไม่มีคนแทน = +373", () => {
  const r = calculate({ ...base, group: "B2", hasSubstitute: false });
  assert.equal(r.costDiff, 373);
});

test("B3 ค่าปรับอื่น 200 = +73", () => {
  const r = calculate({ ...base, group: "B3", otherPenalty: 200 });
  assert.equal(r.costDiff, 73);
});

test("C ตำแหน่งว่าง 11,000/30 = 367 → -133", () => {
  const r = calculate({ ...base, group: "C", employeeSalary: null });
  assert.equal(r.salarySnapshot, 11000);
  assert.equal(r.wageDeduct, 0);
  assert.equal(r.costDiff, -133);
});

test("ไม่มีคนแทน ค่าแทนงานถูกตั้งเป็น 0 และลูกค้าปรับ", () => {
  const r = calculate({ ...base, group: "A", hasSubstitute: false, subWage: 500 });
  assert.equal(r.customerPenalty, 1500);
  assert.equal(r.costDiff, -1500);
});

test("ตัวอักษรไทย", () => {
  assert.equal(thaiBahtText(2000), "สองพันบาทถ้วน");
  assert.equal(thaiBahtText(1521), "หนึ่งพันห้าร้อยยี่สิบเอ็ดบาทถ้วน");
  assert.equal(thaiBahtText(11), "สิบเอ็ดบาทถ้วน");
  assert.equal(thaiBahtText(1000000), "หนึ่งล้านบาทถ้วน");
  assert.equal(thaiBahtText(21000001), "ยี่สิบเอ็ดล้านหนึ่งบาทถ้วน");
});
