import { batchSummary } from "@/lib/reports";
import ReportTable from "@/components/ReportTable";
import PrintButton from "@/components/PrintButton";

export const dynamic = "force-dynamic";

export default async function Summary({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await batchSummary({ batchId: id });
  return (
    <>
      <div className="toolbar no-print">
        <a href={`/claims/${id}`}>‹ กลับ</a>
        <a className="btn secondary" href={`/api/export?report=batch&batchId=${id}`}>Export Excel</a>
        <PrintButton />
      </div>
      <h1>{t.title}</h1>
      <ReportTable t={t} />
    </>
  );
}
