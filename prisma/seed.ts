// ข้อมูลตั้งต้น: สังกัด ประเภทการลา หน่วยงาน 7 แห่ง แถว TOR (ตามรายงาน 005 ธ.ค. 2569) และผู้ใช้คนแรก
// รันซ้ำได้ (upsert) ไม่ลบข้อมูลที่มีอยู่
import { PrismaClient } from "@prisma/client";
import { scryptSync, randomBytes } from "node:crypto";

const prisma = new PrismaClient();

const COMPANIES = [
  { code: "SPE", nameTh: "บริษัท สปีดี้ แพคเก็จ เอ็กซ์เพรส จำกัด", nameEn: "SPEEDY PACKAGE EXPRESS CO.,LTD", name005: "บริษัท สปีดี้ แพคเก็จ เอ็กซ์เพรส จำกัด" },
  { code: "PNC", nameTh: "บริษัท พินนาเคิล ซอร์ส จำกัด", nameEn: "Pinacle Source Co.,Ltd.", name005: "บริษัท พีเอ็นซี เอ็กซ์เพรส จำกัด" },
];

const LEAVE_TYPES = [
  { code: "SICK_PAID", name: "ลาป่วย (จ่าย)", group: "A" },
  { code: "VACATION", name: "ลาพักร้อน", group: "A" },
  { code: "PERSONAL_PAID", name: "ลากิจ (จ่าย)", group: "A" },
  { code: "ORDAIN", name: "ลาบวช", group: "A" },
  { code: "MATERNITY", name: "ลาคลอด", group: "A" },
  { code: "PERSONAL", name: "ลากิจ (ไม่จ่าย)", group: "B1" },
  { code: "SICK", name: "ลาป่วย (ไม่จ่าย)", group: "B1" },
  { code: "ABSENT", name: "ขาดงาน", group: "B2" },
  { code: "PENALTY", name: "ลาหยุดมีค่าปรับ", group: "B3" },
  { code: "RESIGN", name: "ลาออก", group: "C" },
  { code: "REPLACE", name: "เปลี่ยนตัว", group: "C" },
  { code: "SUSPEND", name: "พักงาน", group: "C" },
  { code: "VACANT", name: "ตำแหน่งว่าง", group: "C" },
  { code: "NEW_POS", name: "ตำแหน่งใหม่", group: "C" },
];

// หน่วยงาน (ชื่อตรงกับคอลัมน์ "หน่วยงานที่ประจำ (ไทย)") + ค่าปรับต่อวัน + แถว TOR
const CUSTOMERS = [
  {
    name: "บริษัท ท่าอากาศยานไทย จำกัด (มหาชน)", short: "AOT", penalty: 2500,
    tors: [{ group: "ธุรการ", position: "พนักงานธุรการ", label: "AOT ธุรการ (สุวรรณภูมิ)", count: 91, rate: 11680, seq: 1 }],
  },
  {
    name: "การไฟฟ้าฝ่ายผลิตแห่งประเทศไทย", short: "กฟผ.", penalty: 0,
    tors: [{ group: "ธุรการ", position: "พนักงานธุรการ", label: "กฟผ.", count: 365, rate: 14100, seq: 2 }],
  },
  {
    name: "ธนาคารเพื่อการเกษตรและสหกรณ์การเกษตร (ธ.ก.ส.)", short: "ธกส.", penalty: 600,
    tors: [{ group: "ธุรการ", position: "พนักงานธุรการ", label: "ธกส.", count: 212, rate: 12000, seq: 3 }],
  },
  {
    name: "บริษัท สยามพิวรรธน์ จำกัด", short: "สยามพิวรรธน์", penalty: 0,
    tors: [
      { group: "ธุรการ", position: "พนักงานธุรการ", label: "สยามพิวรรธน์", count: 2, rate: 15000, seq: 4 },
      { group: "พขร.", position: "พนักงานขับรถ", label: "สยามพิวรรธน์-พขร", count: 7, rate: 16000, seq: 3 },
    ],
  },
  {
    name: "ธนาคารออมสิน", short: "ธ.ออมสิน", penalty: 1500,
    tors: [{ group: "พขร.", position: "พนักงานขับรถ", label: "ธ.ออมสิน", count: 58, rate: 11000, seq: 1 }],
  },
  {
    name: "บรรษัทประกันสินเชื่ออุตสาหกรรมขนาดย่อม (บสย.)", short: "บสย.", penalty: 1500,
    tors: [{ group: "พขร.", position: "พนักงานขับรถ", label: "บสย.", count: 17, rate: 12900, seq: 2 }],
  },
  {
    name: "บริษัท ไอคอนสยาม จำกัด", short: "ไอคอนสยาม", penalty: 0,
    tors: [{ group: "พขร.", position: "พนักงานขับรถ", label: "ไอคอน-พขร", count: 2, rate: 16000, seq: 4 }],
  },
];

async function main() {
  for (const c of COMPANIES) {
    await prisma.company.upsert({ where: { code: c.code }, update: {}, create: c });
  }
  const spe = await prisma.company.findUniqueOrThrow({ where: { code: "SPE" } });

  for (const [i, lt] of LEAVE_TYPES.entries()) {
    await prisma.leaveType.upsert({ where: { code: lt.code }, update: {}, create: { ...lt, sortOrder: i + 1 } });
  }

  for (const c of CUSTOMERS) {
    const cust = await prisma.customer.upsert({
      where: { name: c.name },
      update: {},
      create: { companyId: spe.id, name: c.name, shortName: c.short, penaltyPerDay: c.penalty },
    });
    for (const t of c.tors) {
      await prisma.tor.upsert({
        where: { customerId_positionName: { customerId: cust.id, positionName: t.position } },
        update: {},
        create: {
          customerId: cust.id, reportGroup: t.group, positionName: t.position, rowLabel: t.label,
          torCount: t.count, salaryRate: t.rate, reportSeq: t.seq,
        },
      });
    }
  }

  const username = process.env.ADMIN_USERNAME || "admin";
  const password = process.env.ADMIN_PASSWORD;
  const exists = await prisma.appUser.findUnique({ where: { username } });
  if (!exists) {
    if (!password) {
      console.warn("ยังไม่ได้ตั้ง ADMIN_PASSWORD จึงยังไม่สร้างผู้ใช้คนแรก");
    } else {
      const salt = randomBytes(16).toString("hex");
      const passwordHash = `${salt}:${scryptSync(password, salt, 32).toString("hex")}`;
      await prisma.appUser.create({ data: { username, displayName: username, passwordHash } });
      console.log(`สร้างผู้ใช้ ${username} แล้ว`);
    }
  }
  console.log("seed เสร็จ");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
