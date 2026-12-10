"use client";
export default function PrintButton({ label = "พิมพ์" }: { label?: string }) {
  return <button type="button" className="secondary no-print" onClick={() => window.print()}>{label}</button>;
}
