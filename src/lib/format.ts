const dateFmt = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: process.env.NEXT_PUBLIC_TIME_ZONE || "America/Monterrey",
});
const dayFmt = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeZone: process.env.NEXT_PUBLIC_TIME_ZONE || "America/Monterrey",
});
const numFmt = new Intl.NumberFormat("es-MX");

export function fmtDate(value: string | null | undefined) {
  return value ? dateFmt.format(new Date(value)) : "—";
}
export function fmtDay(value: string | null | undefined) {
  return value ? dayFmt.format(new Date(value)) : "—";
}
export function fmtNum(n: number) {
  return numFmt.format(n);
}
