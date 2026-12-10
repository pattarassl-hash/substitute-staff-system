FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npx prisma generate && npx next build
ENV NODE_ENV=production PORT=3000 TZ=Asia/Bangkok
EXPOSE 3000
# สร้าง/อัปเดตตาราง → ใส่ข้อมูลตั้งต้น (รันซ้ำได้) → เปิดเว็บ
CMD ["sh", "-c", "npx prisma migrate deploy && npx tsx prisma/seed.ts && npx next start -p ${PORT}"]
