// วันที่ทั้งหมดเก็บเป็นวันที่ UTC เที่ยงคืน (คอลัมน์ @db.Date)
export const TH_MONTHS = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];
export const TH_MONTHS_SHORT = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

export function parseISODate(s: string | null | undefined): Date | null {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function toISODate(d: Date | null | undefined): string {
  if (!d) return "";
  return d.toISOString().slice(0, 10);
}

/** วันนี้ตามเวลาประเทศไทย */
export function todayISO(): string {
  const now = new Date(Date.now() + 7 * 3600 * 1000);
  return now.toISOString().slice(0, 10);
}

/** 10/12/2569 */
export function fmtThaiDate(d: Date | null | undefined): string {
  if (!d) return "";
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getUTCFullYear() + 543}`;
}

/** 10 ธ.ค. 69 */
export function fmtThaiShort(d: Date | null | undefined): string {
  if (!d) return "";
  return `${d.getUTCDate()} ${TH_MONTHS_SHORT[d.getUTCMonth()]} ${String(d.getUTCFullYear() + 543).slice(2)}`;
}

/** ธันวาคม 2569 */
export function fmtThaiMonth(year: number, month1: number): string {
  return `${TH_MONTHS[month1 - 1]} ${year + 543}`;
}

export function monthRange(ym: string): { start: Date; end: Date; year: number; month: number; days: number } {
  const [y, m] = ym.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end = new Date(Date.UTC(y, m, 1)); // exclusive
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { start, end, year: y, month: m, days };
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getTime() + n * 86400000);
}

export function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

/** แปลงวันที่จาก Excel (Date, ตัวเลข serial หรือข้อความ dd/mm/yyyy พ.ศ./ค.ศ.) */
export function parseExcelDate(v: unknown): Date | null {
  if (v == null || v === "") return null;
  if (v instanceof Date) return new Date(Date.UTC(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate()));
  if (typeof v === "number") {
    const ms = Math.round((v - 25569) * 86400000);
    const d = new Date(ms);
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  }
  const s = String(v).trim();
  const iso = parseISODate(s);
  if (iso) return iso;
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(s);
  if (m) {
    let y = Number(m[3]);
    if (y < 100) y += 2500;
    if (y > 2400) y -= 543;
    return new Date(Date.UTC(y, Number(m[2]) - 1, Number(m[1])));
  }
  return null;
}

export const fmtMoney = (n: number | null | undefined) =>
  n == null ? "" : n.toLocaleString("th-TH", { maximumFractionDigits: 0 });
