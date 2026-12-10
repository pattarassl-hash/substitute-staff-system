// แปลงจำนวนเงินเป็นตัวอักษรไทย เช่น 2000 → "สองพันบาทถ้วน"
const DIGITS = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
const PLACES = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"];

function readGroup(n: number): string {
  // n < 1,000,000
  const s = String(n);
  let out = "";
  const len = s.length;
  for (let i = 0; i < len; i++) {
    const d = Number(s[i]);
    const place = len - i - 1;
    if (d === 0) continue;
    if (place === 1 && d === 1) out += "สิบ";
    else if (place === 1 && d === 2) out += "ยี่สิบ";
    else if (place === 0 && d === 1 && len > 1) out += "เอ็ด";
    else out += DIGITS[d] + PLACES[place];
  }
  return out;
}

function readInteger(n: number): string {
  if (n === 0) return "ศูนย์";
  let out = "";
  const millions = Math.floor(n / 1_000_000);
  const rest = n % 1_000_000;
  if (millions > 0) out += readInteger(millions) + "ล้าน";
  if (rest > 0) out += readGroup(rest);
  return out;
}

export function thaiBahtText(amount: number): string {
  const neg = amount < 0;
  const abs = Math.abs(amount);
  const baht = Math.floor(abs);
  const satang = Math.round((abs - baht) * 100);
  let text = readInteger(baht) + "บาท";
  text += satang === 0 ? "ถ้วน" : readInteger(satang) + "สตางค์";
  return (neg ? "ลบ" : "") + text;
}
