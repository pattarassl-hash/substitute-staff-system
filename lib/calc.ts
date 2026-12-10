// กฎการคำนวณต่อ 1 รายการทดแทน ตามเอกสารออกแบบ (ยืนยันแล้ว 10 ธ.ค. 2569)
// - ค่าแรงต่อวัน = เงินเดือน ÷ 30 (ตายตัวทุกเดือน) ปัดเศษ .50 ขึ้น
// - หักค่าแรง: กลุ่ม B1, B2, B3
// - ค่าปรับตามสัญญา (หักผู้ลา): กลุ่ม B2 ใช้ค่าปรับของผู้ลาในฐานข้อมูล
// - ค่าปรับอื่นๆ: กลุ่ม B3 กรอกเอง
// - ลูกค้าปรับบริษัท: กลุ่ม B2 เสมอ หรือเมื่อไม่มีคนแทน (ขาดส่ง)
// - กลุ่ม C ไม่หักค่าแรง แต่ส่วนต่างเทียบกับอัตราเงินเดือนของตำแหน่ง ÷ 30
// - ส่วนต่าง = (หักค่าแรง + ค่าปรับตามสัญญา + ค่าปรับอื่น) − (ค่าแทนงาน + ค่าเดินทาง + ค่าปรับที่ลูกค้าปรับ)
//   ติดลบ = บริษัทแบกรับ

export type LeaveGroup = "A" | "B1" | "B2" | "B3" | "C";

export const LEAVE_GROUPS: Record<LeaveGroup, string> = {
  A: "ลาได้รับค่าแรงตามปกติ",
  B1: "ไม่ได้รับค่าแรง",
  B2: "ไม่ได้รับค่าแรง + ค่าปรับตามสัญญา",
  B3: "ไม่ได้รับค่าแรง + ค่าปรับอื่นๆ",
  C: "ประเภทอื่นๆ (เทียบเงินเดือน)",
};

export interface CalcInput {
  group: LeaveGroup;
  /** เงินเดือนผู้ลา (กลุ่ม A/B) */
  employeeSalary: number | null;
  /** อัตราเงินเดือนของตำแหน่งในหน่วยงาน (ใช้กับกลุ่ม C หรือเมื่อไม่มีผู้ลา) */
  torSalaryRate: number;
  /** ค่าปรับต่อวันของผู้ลา (คอลัมน์ ค่าปรับ) */
  employeePenalty: number | null;
  /** ค่าปรับต่อวันตามสัญญาหน่วยงาน (ลูกค้าปรับบริษัท) */
  customerPenaltyPerDay: number;
  hasSubstitute: boolean;
  subWage: number;
  travelCost: number;
  otherPenalty: number;
}

export interface CalcResult {
  salarySnapshot: number;
  dailyRate: number;
  wageDeduct: number;
  contractPenalty: number;
  otherPenalty: number;
  customerPenalty: number;
  costDiff: number;
}

/** ปัดเศษตามหลักคณิตศาสตร์ (.50 ขึ้น) */
export function roundHalfUp(n: number): number {
  return Math.sign(n) * Math.floor(Math.abs(n) + 0.5);
}

export function dailyRate(salary: number): number {
  return roundHalfUp(salary / 30);
}

const toInt = (v: number | null | undefined) => (v == null || Number.isNaN(v) ? 0 : roundHalfUp(Number(v)));

export function calculate(input: CalcInput): CalcResult {
  const subWage = input.hasSubstitute ? toInt(input.subWage) : 0;
  const travel = input.hasSubstitute ? toInt(input.travelCost) : 0;
  const g = input.group;

  const salarySnapshot =
    g === "C" || input.employeeSalary == null ? toInt(input.torSalaryRate) : toInt(input.employeeSalary);
  const rate = dailyRate(salarySnapshot);

  let wageDeduct = 0;
  let contractPenalty = 0;
  let otherPenalty = 0;

  if (g === "B1" || g === "B2" || g === "B3") wageDeduct = rate;
  if (g === "B2") contractPenalty = toInt(input.employeePenalty ?? input.customerPenaltyPerDay);
  if (g === "B3") otherPenalty = toInt(input.otherPenalty);

  const customerPenalty =
    g === "B2" || !input.hasSubstitute ? toInt(input.customerPenaltyPerDay) : 0;

  // กลุ่ม C ไม่หักค่าแรงใคร แต่เทียบกับเงินเดือนของอัตราที่ไม่ต้องจ่าย (ค่าแรงต่อวัน)
  const saved = g === "C" ? rate : wageDeduct + contractPenalty + otherPenalty;
  const costDiff = saved - (subWage + travel + customerPenalty);

  return { salarySnapshot, dailyRate: rate, wageDeduct, contractPenalty, otherPenalty, customerPenalty, costDiff };
}

/** สถานะเบิกเริ่มต้นของรายการ */
export function initialClaimStatus(hasSubstitute: boolean, subWage: number, travel: number): string {
  return hasSubstitute && subWage + travel > 0 ? "ยังไม่เบิก" : "ไม่ต้องเบิก";
}

export const LOCKED_STATUSES = ["อยู่ในรอบเบิก", "เบิกแล้ว"];
