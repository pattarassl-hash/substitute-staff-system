export default function ClaimBadge({ status }: { status: string }) {
  const cls = status === "อยู่ในรอบเบิก" ? "lock" : status === "เบิกแล้ว" ? "done" : status === "ไม่ต้องเบิก" ? "none" : "";
  return <span className={`badge ${cls}`}>{status}</span>;
}
