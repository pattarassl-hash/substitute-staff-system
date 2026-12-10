import ReportPage from "@/components/ReportPage";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <ReportPage report="person" heading="รายงานการทำงานรายบุคคล" filters={["range", "sub", "emp"]} params={await searchParams} />;
}
