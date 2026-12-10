import ReportPage from "@/components/ReportPage";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <ReportPage report="group-c" heading="เทียบค่าแทนงานกับเงินเดือน (กลุ่ม C)" filters={["range", "company", "customer"]} params={await searchParams} />;
}
