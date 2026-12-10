"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { hashPassword, requireUser } from "@/lib/auth";
import { parseISODate } from "@/lib/dates";
import { syncTorPositions } from "@/lib/positions";

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const n = (fd: FormData, k: string) => Math.round(Number(s(fd, k).replace(/,/g, "")) || 0);
const opt = (fd: FormData, k: string) => s(fd, k) || null;

export async function saveCompany(fd: FormData) {
  await requireUser();
  await prisma.company.update({
    where: { id: n(fd, "id") },
    data: { nameTh: s(fd, "nameTh"), nameEn: s(fd, "nameEn"), name005: opt(fd, "name005"), address: opt(fd, "address"), phone: opt(fd, "phone"), fax: opt(fd, "fax") },
  });
  revalidatePath("/master/customers");
}

export async function saveCustomer(fd: FormData) {
  await requireUser();
  const data = {
    companyId: n(fd, "companyId"),
    name: s(fd, "name"),
    nameEn: opt(fd, "nameEn"),
    shortName: s(fd, "shortName") || s(fd, "name"),
    penaltyPerDay: n(fd, "penaltyPerDay"),
    status: s(fd, "status") || "ใช้งาน",
  };
  const id = n(fd, "id");
  if (id) await prisma.customer.update({ where: { id }, data });
  else await prisma.customer.create({ data });
  revalidatePath("/master/customers");
}

export async function saveTor(fd: FormData) {
  await requireUser();
  const data = {
    customerId: n(fd, "customerId"),
    reportGroup: s(fd, "reportGroup"),
    positionName: s(fd, "positionName"),
    rowLabel: s(fd, "rowLabel"),
    torCount: n(fd, "torCount"),
    salaryRate: n(fd, "salaryRate"),
    reportSeq: n(fd, "reportSeq"),
    effectiveFrom: parseISODate(s(fd, "effectiveFrom")) ?? new Date(),
  };
  const id = n(fd, "id");
  const tor = id ? await prisma.tor.update({ where: { id }, data }) : await prisma.tor.create({ data });
  await syncTorPositions(prisma, tor.id);
  revalidatePath("/master/customers");
}

export async function saveEmployee(fd: FormData) {
  await requireUser();
  const id = n(fd, "id");
  const status = s(fd, "status");
  const e = await prisma.employee.update({
    where: { id },
    data: {
      salary: n(fd, "salary"),
      penalty: n(fd, "penalty"),
      status,
      resignDate: status === "ลาออก" ? parseISODate(s(fd, "resignDate")) : null,
    },
  });
  if (e.torId) await syncTorPositions(prisma, e.torId);
  revalidatePath("/master/employees");
}

export async function saveSubstitute(fd: FormData) {
  await requireUser();
  const data = {
    code: s(fd, "code"),
    name: s(fd, "name"),
    type: s(fd, "type"),
    companyId: n(fd, "companyId") || null,
    phone: opt(fd, "phone"),
    bankName: opt(fd, "bankName"),
    accountType: opt(fd, "accountType"),
    accountNo: opt(fd, "accountNo"),
    defaultWage: n(fd, "defaultWage"),
    defaultTravel: n(fd, "defaultTravel"),
    active: fd.get("active") === "on",
  };
  if (!data.code || !data.name) return;
  const id = n(fd, "id");
  if (id) await prisma.substitute.update({ where: { id }, data });
  else await prisma.substitute.create({ data });
  revalidatePath("/master/substitutes");
}

export async function saveLeaveType(fd: FormData) {
  await requireUser();
  const code = s(fd, "code").toUpperCase();
  if (!code) return;
  const data = { name: s(fd, "name"), group: s(fd, "group"), sortOrder: n(fd, "sortOrder"), active: fd.get("active") === "on" };
  await prisma.leaveType.upsert({ where: { code }, update: data, create: { code, ...data } });
  revalidatePath("/master/leave-types");
}

export async function saveUser(fd: FormData) {
  await requireUser();
  const username = s(fd, "username");
  const password = s(fd, "password");
  if (!username) return;
  const existing = await prisma.appUser.findUnique({ where: { username } });
  const data: { displayName: string; active: boolean; passwordHash?: string } = {
    displayName: s(fd, "displayName") || username,
    active: fd.get("active") === "on",
  };
  if (password) data.passwordHash = hashPassword(password);
  if (existing) await prisma.appUser.update({ where: { username }, data });
  else if (password) await prisma.appUser.create({ data: { username, ...data, passwordHash: data.passwordHash! } });
  revalidatePath("/master/users");
}
