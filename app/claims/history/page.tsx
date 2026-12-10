import ReportPage from "@/components/ReportPage";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <ReportPage report="search" heading="ประวัติการเบิก" filters={["range", "company", "customer", "sub", "status", "jobId"]} params={await searchParams} />;
}
