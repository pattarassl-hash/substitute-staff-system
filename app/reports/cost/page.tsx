import ReportPage from "@/components/ReportPage";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <ReportPage report="cost" heading="รายงานต้นทุนส่วนต่าง" filters={["range", "company", "customer"]} params={await searchParams} />;
}
