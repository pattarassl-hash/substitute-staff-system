export default function Money({ v, sign }: { v: number | null | undefined; sign?: boolean }) {
  if (v == null) return null;
  const cls = sign ? (v < 0 ? "neg" : v > 0 ? "pos" : "") : "";
  return <span className={cls}>{v.toLocaleString("th-TH")}</span>;
}
