import ReportPage from "@/components/ReportPage";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <ReportPage report="search" heading="ค้นหารายการทดแทน" filters={["range", "company", "customer", "sub", "status", "group", "jobId"]} params={await searchParams} />;
}
