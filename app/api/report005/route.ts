import { NextRequest } from "next/server";
import { build005, excel005 } from "@/lib/report005";
import { currentUser } from "@/lib/auth";
import { todayISO } from "@/lib/dates";

export async function GET(req: NextRequest) {
  if (!(await currentUser())) return new Response("unauthorized", { status: 401 });
  const ym = req.nextUrl.searchParams.get("month") || todayISO().slice(0, 7);
  const group = req.nextUrl.searchParams.get("group") || "ธุรการ";
  const sheets = await build005(ym, group);
  const buf = await excel005(sheets);
  const [y, m] = ym.split("-").map(Number);
  const name = encodeURIComponent(`005-${String(m).padStart(2, "0")}-${y + 543}-${group.replace(".", "")}.xlsx`);
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename*=UTF-8''${name}`,
    },
  });
}
