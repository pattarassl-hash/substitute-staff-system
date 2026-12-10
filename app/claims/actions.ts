"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { cancelBatch, createBatch, markBatchPaid } from "@/lib/claims";
import { parseISODate, todayISO } from "@/lib/dates";
import { prisma } from "@/lib/db";

export async function createBatchAction(_: { error?: string }, fd: FormData): Promise<{ error?: string }> {
  await requireUser();
  const r = await createBatch({
    companyCode: String(fd.get("company")),
    ids: fd.getAll("ids").map(Number),
    claimant: String(fd.get("claimant") || "").trim(),
    claimDate: parseISODate(String(fd.get("claimDate"))) ?? parseISODate(todayISO())!,
    dueDate: parseISODate(String(fd.get("dueDate") || "")),
    remark: String(fd.get("remark") || "").trim() || null,
  });
  if (r.error) return { error: r.error };
  redirect(`/claims/${r.batchId}`);
}

export async function markPaidAction(fd: FormData) {
  await requireUser();
  const id = Number(fd.get("id"));
  await markBatchPaid(id, parseISODate(String(fd.get("paidDate"))) ?? parseISODate(todayISO())!);
  revalidatePath(`/claims/${id}`);
}

export async function cancelBatchAction(fd: FormData) {
  const u = await requireUser();
  const id = Number(fd.get("id"));
  await cancelBatch(id, String(fd.get("reason") || ""), u.name);
  revalidatePath(`/claims/${id}`);
}

export async function setNoClaimAction(fd: FormData) {
  await requireUser();
  const id = Number(fd.get("id"));
  const to = String(fd.get("to"));
  if (!["ยังไม่เบิก", "ไม่ต้องเบิก"].includes(to)) return;
  await prisma.substitution.updateMany({ where: { id, voucherId: null, claimStatus: { in: ["ยังไม่เบิก", "ไม่ต้องเบิก"] } }, data: { claimStatus: to } });
  revalidatePath("/claims/new");
}
