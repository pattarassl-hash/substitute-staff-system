"use server";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { applyImport, buildPreview, parseEmployeeFile, type ImportPreview } from "@/lib/importEmployees";
import type { Prisma } from "@prisma/client";

export async function uploadAction(_: { error?: string }, fd: FormData): Promise<{ error?: string }> {
  await requireUser();
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "กรุณาเลือกไฟล์ .xlsx" };
  let logId: number;
  try {
    const { rows, errors } = await parseEmployeeFile(await file.arrayBuffer(), file.name);
    const preview = await buildPreview(rows, errors, file.name);
    const log = await prisma.importLog.create({
      data: {
        kind: "employee",
        fileName: file.name,
        status: "preview",
        summary: { new: preview.newRows.length, changed: preview.changed.length, errors: preview.errors.length } as Prisma.InputJsonValue,
        payload: preview as unknown as Prisma.InputJsonValue,
      },
    });
    logId = log.id;
  } catch (e) {
    return { error: (e as Error).message };
  }
  redirect(`/import?log=${logId}`);
}

export async function confirmAction(fd: FormData) {
  await requireUser();
  const id = Number(fd.get("logId"));
  const log = await prisma.importLog.findUnique({ where: { id } });
  if (!log || log.status !== "preview") redirect("/import");
  const approved = new Set(fd.getAll("approve").map(String));
  const result = await applyImport(log.payload as unknown as ImportPreview, approved);
  await prisma.importLog.update({
    where: { id },
    data: { status: "applied", appliedAt: new Date(), summary: { ...(log.summary as object), ...result } as Prisma.InputJsonValue },
  });
  redirect(`/import?log=${id}`);
}

export async function cancelImportAction(fd: FormData) {
  await requireUser();
  await prisma.importLog.update({ where: { id: Number(fd.get("logId")) }, data: { status: "cancelled" } });
  redirect("/import");
}
