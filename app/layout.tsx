import "./globals.css";
import type { Metadata } from "next";
import { currentUser } from "@/lib/auth";
import { logout } from "./login/actions";

export const metadata: Metadata = { title: "ระบบบันทึกพนักงานทดแทน" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <html lang="th">
      <body>
        {user ? (
          <div className="shell">
            <nav className="side">
              <div className="brand">ระบบบันทึก<br />พนักงานทดแทน</div>
              <a href="/">Dashboard</a>
              <div className="sec">งานประจำวัน</div>
              <a href="/entries">บันทึกทดแทนรายวัน</a>
              <a href="/entries/search">ค้นหารายการ</a>
              <div className="sec">เบิกจ่าย</div>
              <a href="/claims/new">สร้างรอบเบิก</a>
              <a href="/claims">รอบเบิกทั้งหมด</a>
              <a href="/claims/history">ประวัติการเบิก</a>
              <div className="sec">รายงาน</div>
              <a href="/reports/005">รายงาน 005</a>
              <a href="/reports/daily">ส่งพนักงานทดแทนรายวัน</a>
              <a href="/reports/person">รายบุคคล</a>
              <a href="/reports/cost">ต้นทุนส่วนต่าง</a>
              <a href="/reports/group-c">เทียบเงินเดือน (กลุ่ม C)</a>
              <div className="sec">ข้อมูลหลัก</div>
              <a href="/import">Import ฐานพนักงาน</a>
              <a href="/master/customers">หน่วยงานและ TOR</a>
              <a href="/master/employees">พนักงานประจำ</a>
              <a href="/master/substitutes">พนักงานทดแทน</a>
              <a href="/master/leave-types">ประเภทการลา</a>
              <a href="/master/users">ผู้ใช้งาน</a>
              <div className="user">
                {user.name}
                <form action={logout}>
                  <button className="secondary" style={{ marginTop: 6, padding: "3px 10px" }}>ออกจากระบบ</button>
                </form>
              </div>
            </nav>
            <main>{children}</main>
          </div>
        ) : (
          <main>{children}</main>
        )}
      </body>
    </html>
  );
}
