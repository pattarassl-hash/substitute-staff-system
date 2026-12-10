-- CreateTable
CREATE TABLE "Company" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "nameTh" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "name005" TEXT,

    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Customer" (
    "id" SERIAL NOT NULL,
    "companyId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "nameEn" TEXT,
    "shortName" TEXT NOT NULL,
    "penaltyPerDay" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ใช้งาน',

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tor" (
    "id" SERIAL NOT NULL,
    "customerId" INTEGER NOT NULL,
    "reportGroup" TEXT NOT NULL,
    "positionName" TEXT NOT NULL,
    "rowLabel" TEXT NOT NULL,
    "torCount" INTEGER NOT NULL,
    "salaryRate" INTEGER NOT NULL,
    "reportSeq" INTEGER NOT NULL DEFAULT 0,
    "effectiveFrom" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Tor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Position" (
    "id" SERIAL NOT NULL,
    "torId" INTEGER NOT NULL,
    "seq" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "employeeId" INTEGER,
    "vacantFrom" DATE,

    CONSTRAINT "Position_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Employee" (
    "id" SERIAL NOT NULL,
    "companyId" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "nameTh" TEXT NOT NULL,
    "nameEn" TEXT,
    "positionTh" TEXT NOT NULL,
    "positionEn" TEXT,
    "unitTh" TEXT NOT NULL,
    "unitEn" TEXT,
    "startDate" DATE,
    "salary" INTEGER NOT NULL,
    "contractText" TEXT,
    "penalty" INTEGER NOT NULL DEFAULT 0,
    "customerId" INTEGER NOT NULL,
    "torId" INTEGER,
    "resignDate" DATE,
    "status" TEXT NOT NULL DEFAULT 'ทำงาน',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Substitute" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "companyId" INTEGER,
    "phone" TEXT,
    "bankName" TEXT,
    "accountType" TEXT,
    "accountNo" TEXT,
    "defaultWage" INTEGER NOT NULL DEFAULT 0,
    "defaultTravel" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Substitute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeaveType" (
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "group" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "LeaveType_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "Substitution" (
    "id" SERIAL NOT NULL,
    "jobId" TEXT NOT NULL,
    "workDate" DATE NOT NULL,
    "customerId" INTEGER NOT NULL,
    "torId" INTEGER NOT NULL,
    "absentEmpId" INTEGER,
    "leaveCode" TEXT NOT NULL,
    "subId" INTEGER,
    "subWage" INTEGER NOT NULL DEFAULT 0,
    "travelCost" INTEGER NOT NULL DEFAULT 0,
    "salarySnapshot" INTEGER NOT NULL DEFAULT 0,
    "wageDeduct" INTEGER NOT NULL DEFAULT 0,
    "contractPenalty" INTEGER NOT NULL DEFAULT 0,
    "otherPenalty" INTEGER NOT NULL DEFAULT 0,
    "customerPenalty" INTEGER NOT NULL DEFAULT 0,
    "costDiff" INTEGER NOT NULL DEFAULT 0,
    "claimStatus" TEXT NOT NULL DEFAULT 'ยังไม่เบิก',
    "voucherId" INTEGER,
    "claimedDate" DATE,
    "remark" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Substitution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClaimBatch" (
    "id" SERIAL NOT NULL,
    "batchNo" TEXT NOT NULL,
    "companyId" INTEGER NOT NULL,
    "claimant" TEXT NOT NULL,
    "claimDate" DATE NOT NULL,
    "dueDate" DATE,
    "status" TEXT NOT NULL DEFAULT 'รอเบิก',
    "paidDate" DATE,
    "remark" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClaimBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClaimVoucher" (
    "id" SERIAL NOT NULL,
    "batchId" INTEGER NOT NULL,
    "voucherNo" TEXT NOT NULL,
    "subId" INTEGER NOT NULL,
    "totalWage" INTEGER NOT NULL,
    "totalTravel" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,

    CONSTRAINT "ClaimVoucher_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImportLog" (
    "id" SERIAL NOT NULL,
    "kind" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "summary" JSONB NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "appliedAt" TIMESTAMP(3),

    CONSTRAINT "ImportLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppUser" (
    "id" SERIAL NOT NULL,
    "username" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppUser_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Company_code_key" ON "Company"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_name_key" ON "Customer"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Tor_customerId_positionName_key" ON "Tor"("customerId", "positionName");

-- CreateIndex
CREATE UNIQUE INDEX "Position_employeeId_key" ON "Position"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "Position_torId_seq_key" ON "Position"("torId", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_code_key" ON "Employee"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Substitute_code_key" ON "Substitute"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Substitution_jobId_key" ON "Substitution"("jobId");

-- CreateIndex
CREATE INDEX "Substitution_workDate_idx" ON "Substitution"("workDate");

-- CreateIndex
CREATE INDEX "Substitution_customerId_workDate_idx" ON "Substitution"("customerId", "workDate");

-- CreateIndex
CREATE UNIQUE INDEX "ClaimBatch_batchNo_key" ON "ClaimBatch"("batchNo");

-- CreateIndex
CREATE UNIQUE INDEX "ClaimVoucher_voucherNo_key" ON "ClaimVoucher"("voucherNo");

-- CreateIndex
CREATE UNIQUE INDEX "AppUser_username_key" ON "AppUser"("username");

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tor" ADD CONSTRAINT "Tor_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Position" ADD CONSTRAINT "Position_torId_fkey" FOREIGN KEY ("torId") REFERENCES "Tor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Position" ADD CONSTRAINT "Position_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_torId_fkey" FOREIGN KEY ("torId") REFERENCES "Tor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Substitute" ADD CONSTRAINT "Substitute_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Substitution" ADD CONSTRAINT "Substitution_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Substitution" ADD CONSTRAINT "Substitution_torId_fkey" FOREIGN KEY ("torId") REFERENCES "Tor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Substitution" ADD CONSTRAINT "Substitution_absentEmpId_fkey" FOREIGN KEY ("absentEmpId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Substitution" ADD CONSTRAINT "Substitution_leaveCode_fkey" FOREIGN KEY ("leaveCode") REFERENCES "LeaveType"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Substitution" ADD CONSTRAINT "Substitution_subId_fkey" FOREIGN KEY ("subId") REFERENCES "Substitute"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Substitution" ADD CONSTRAINT "Substitution_voucherId_fkey" FOREIGN KEY ("voucherId") REFERENCES "ClaimVoucher"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClaimBatch" ADD CONSTRAINT "ClaimBatch_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClaimVoucher" ADD CONSTRAINT "ClaimVoucher_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "ClaimBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClaimVoucher" ADD CONSTRAINT "ClaimVoucher_subId_fkey" FOREIGN KEY ("subId") REFERENCES "Substitute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
