import { PrismaClient } from "@prisma/client";
import { existsSync, readFileSync } from "node:fs";
import dotenv from "dotenv";

if (existsSync(".env.test")) {
  dotenv.config({ path: ".env.test" });
} else if (existsSync(".env")) {
  dotenv.config();
}

const dbUrl = process.env.DATABASE_URL || "";
if (dbUrl.startsWith("postgres://") || dbUrl.startsWith("postgresql://")) {
  console.log("Using PostgreSQL database. Skipping SQLite schema auto-creation.");
  process.exit(0);
}

const schemaContent = existsSync("prisma/schema.prisma")
  ? readFileSync("prisma/schema.prisma", "utf8")
  : "";
const isPostgresSchema = /provider\s*=\s*"postgresql"/.test(schemaContent);

if (isPostgresSchema) {
  console.error(
    [
      "[db:migrate] prisma/schema.prisma is configured for PostgreSQL, but DATABASE_URL is missing or not a PostgreSQL URL.",
      "  - Set DATABASE_URL (postgresql://...) in .env or .env.test, then run: npx prisma db push",
      "  - To run DB-independent unit tests without PostgreSQL: npx vitest run --exclude \"src/lib/schedules/__tests__/store.test.ts\"",
    ].join("\n"),
  );
  process.exit(1);
}

if (process.env.NODE_ENV !== "production") {
  process.env.DATABASE_URL ||= "file:./dev.db";
}

const prisma = new PrismaClient();

try {
  await prisma.$executeRawUnsafe(`
  CREATE TABLE IF NOT EXISTS "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT,
    "phoneNumber" TEXT,
    "nickname" TEXT NOT NULL,
    "passwordHash" TEXT,
    "isAgeOver14" BOOLEAN,
    "termsAgreedAt" DATETIME,
    "privacyAgreedAt" DATETIME,
    "marketingAgreed" BOOLEAN NOT NULL DEFAULT false,
    "eventSmsAgreed" BOOLEAN NOT NULL DEFAULT false,
    "profileCompleted" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
  )
`);

  await prisma.$executeRawUnsafe(`
  CREATE TABLE IF NOT EXISTS "SocialAccount" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerUserId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SocialAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
  )
`);

  await prisma.$executeRawUnsafe(`
  CREATE TABLE IF NOT EXISTS "Schedule" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "hostTokenHash" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "candidateDays" TEXT NOT NULL,
    "candidateStartHour" INTEGER NOT NULL,
    "candidateEndHour" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "confirmedSlot" TEXT,
    "creatorId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
  )
`);

  await prisma.$executeRawUnsafe(`
  CREATE TABLE IF NOT EXISTS "ScheduleParticipant" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scheduleId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "available" TEXT NOT NULL,
    "submittedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ScheduleParticipant_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "Schedule" ("id") ON DELETE CASCADE ON UPDATE CASCADE
  )
`);

  await prisma.$executeRawUnsafe(
    `CREATE UNIQUE INDEX IF NOT EXISTS "User_email_key" ON "User"("email")`,
  );
  await prisma.$executeRawUnsafe(
    `CREATE UNIQUE INDEX IF NOT EXISTS "User_phoneNumber_key" ON "User"("phoneNumber")`,
  );
  await prisma.$executeRawUnsafe(
    `CREATE UNIQUE INDEX IF NOT EXISTS "User_nickname_key" ON "User"("nickname")`,
  );
  await prisma.$executeRawUnsafe(
    `CREATE UNIQUE INDEX IF NOT EXISTS "SocialAccount_provider_providerUserId_key" ON "SocialAccount"("provider", "providerUserId")`,
  );
  await prisma.$executeRawUnsafe(
    `CREATE UNIQUE INDEX IF NOT EXISTS "Schedule_hostTokenHash_key" ON "Schedule"("hostTokenHash")`,
  );
  await prisma.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "ScheduleParticipant_scheduleId_idx" ON "ScheduleParticipant"("scheduleId")`,
  );

  const scheduleColumns = await prisma.$queryRawUnsafe(
    `PRAGMA table_info("Schedule")`,
  );
  const scheduleColumnNames = new Set(
    scheduleColumns.map((column) => column.name),
  );

  if (!scheduleColumnNames.has("status")) {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "Schedule" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'open'`,
    );
  }

  if (!scheduleColumnNames.has("confirmedSlot")) {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "Schedule" ADD COLUMN "confirmedSlot" TEXT`,
    );
  }

  if (!scheduleColumnNames.has("creatorId")) {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "Schedule" ADD COLUMN "creatorId" TEXT`,
    );
  }
} finally {
  await prisma.$disconnect();
}
