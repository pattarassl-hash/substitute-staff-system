import ReportPage from "@/components/ReportPage";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <ReportPage report="daily" heading="รายงานการส่งพนักงานทดแทนประจำวัน" filters={["date", "company", "customer"]} params={await searchParams} />;
}
