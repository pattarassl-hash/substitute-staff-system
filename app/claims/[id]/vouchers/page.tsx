import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { fmtThaiShort } from "@/lib/dates";
import { thaiBahtText } from "@/lib/thaiBaht";
import PrintButton from "@/components/PrintButton";
import "./voucher.css";

export const dynamic = "force-dynamic";

const money = (n: number) => n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const Box = ({ checked }: { checked?: boolean }) => <span className="box">{checked ? "X" : ""}</span>;

export default async function Vouchers({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ v?: string }> }) {
  const { id } = await params;
  const { v } = await searchParams;
  const b = await prisma.claimBatch.findUnique({
    where: { id: Number(id) },
    include: {
      company: true,
      vouchers: {
        where: v ? { id: Number(v) } : undefined,
        include: { sub: true, substitutions: { include: { tor: true }, orderBy: [{ workDate: "asc" }, { jobId: "asc" }] } },
        orderBy: { voucherNo: "asc" },
      },
    },
  });
  if (!b) notFound();
  const c = b.company;
  return (
    <div className="vouchers">
      <div className="no-print toolbar">
        <a href={`/claims/${b.id}`}>‹ กลับ</a>
        <PrintButton label={`พิมพ์ใบเบิก ${b.vouchers.length} ใบ`} />
        <span className="muted">ตั้งค่าเครื่องพิมพ์เป็น A4 แนวตั้ง ไม่พิมพ์หัว/ท้ายกระดาษของเบราว์เซอร์</span>
      </div>
      {b.vouchers.map((vo) => {
        const transfer = !!vo.sub.accountNo;
        return (
          <section className="voucher" key={vo.id}>
            <header>
              <div className="co-en">{c.nameEn}</div>
              <div className="co-th">{c.nameTh}</div>
              <div className="title">ใบเบิกค่าแทนงาน</div>
            </header>
            <div className="right">วันที่ : {fmtThaiShort(b.claimDate)}</div>
            <div className="right small">เลขที่ : {vo.voucherNo}</div>
            <div className="line"><b>ชื่อผู้เบิก :</b> {vo.sub.name}</div>
            <div className="line"><b>เรียน :</b> กรรมการผู้จัดการ / รองกรรมการผู้จัดการ</div>
            <div className="line"><b>วัตถุประสงค์ :</b> ค่าใช้จ่ายงาน &nbsp; เบิกค่าแทนงาน</div>
            <div className="line"><b>ขอรับเงินภายในวันที่ :</b> {fmtThaiShort(b.dueDate)}</div>
            <table className="items">
              <thead>
                <tr><th>วันที่</th><th>JOB_id</th><th>หน่วยงาน</th><th>ค่าจ้าง (บ.)</th><th>ค่าเดินทาง (บ.)</th><th>หมายเหตุ</th></tr>
              </thead>
              <tbody>
                {vo.substitutions.map((s) => (
                  <tr key={s.id}>
                    <td>{fmtThaiShort(s.workDate)}</td>
                    <td>{s.jobId}</td>
                    <td>{s.tor.rowLabel}</td>
                    <td className="num">{money(s.subWage)}</td>
                    <td className="num">{money(s.travelCost)}</td>
                    <td>{s.remark}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="spacer" />
            <div className="totals">
              <div className="words">{thaiBahtText(vo.total)}</div>
              <div className="sums">
                <div>รวมค่าจ้าง : <span>{money(vo.totalWage)}</span> บาท</div>
                <div>รวมค่าเดินทาง : <span>{money(vo.totalTravel)}</span> บาท</div>
                <div className="net">รวมสุทธิ : <span>{money(vo.total)}</span> บาท</div>
              </div>
            </div>
            <div className="signs">
              <div className="sign">
                <b>ผู้เบิก</b>
                <div><Box /> เบิกคืนเงินสดย่อย</div>
                <div><Box checked={!transfer} /> เบิกเงินสดจากผู้เบิก</div>
                <div><Box checked={transfer} /> เบิกโอนให้ {transfer ? vo.sub.name : "................"}</div>
                <div className="sig">ลงชื่อ ..............................</div>
                <div className="center">( {vo.sub.name} )</div>
                <div>วันที่ ......../......../........</div>
              </div>
              <div className="sign">
                <b>ผู้จัดการ</b>
                <div><Box /> อนุมัติ</div>
                <div><Box /> ไม่อนุมัติ</div>
                <div>หมายเหตุ ..........................</div>
                <div className="sig">ลงชื่อ ..............................</div>
                <div>วันที่ ......../......../........</div>
              </div>
              <div className="sign">
                <b>กรรมการผู้จัดการ/รองกรรมการผู้จัดการ</b>
                <div><Box /> อนุมัติ</div>
                <div><Box /> ไม่อนุมัติ</div>
                <div>หมายเหตุ ..........................</div>
                <div className="sig">ลงชื่อ ..............................</div>
                <div>วันที่ ......../......../........</div>
              </div>
            </div>
            <div className="pay">
              <div>จ่ายโดย &nbsp; เงินสด <Box checked={!transfer} /> &nbsp; เงินโอน <Box checked={transfer} /></div>
              <div>บัญชีธนาคาร <u>{vo.sub.bankName || " ".repeat(20)}</u></div>
              <div>ประเภทบัญชี <u>{vo.sub.accountType || " ".repeat(12)}</u></div>
              <div>เลขที่บัญชี <u>{vo.sub.accountNo || " ".repeat(16)}</u></div>
            </div>
            <div className="payers">
              <div>ลงชื่อ ..............................<br />ผู้จ่ายเงิน<br />วันที่ ......../......../........</div>
              <div>ลงชื่อ ..............................<br />ผู้รับเงิน<br />วันที่ ......../......../........</div>
            </div>
            <footer>
              {c.address}
              {(c.phone || c.fax) && <div>{c.phone && `โทร ${c.phone}`} {c.fax && ` แฟกซ์ ${c.fax}`}</div>}
            </footer>
          </section>
        );
      })}
    </div>
  );
}
