/** Calendar days as the child lives them (no imports, so every domain file can use it). */

/** Local calendar day of an ISO time ("2026-11-16"), given the device's timezone offset in minutes. */
export function dayKey(iso: string, tzOffsetMin: number): string {
  return new Date(new Date(iso).getTime() - tzOffsetMin * 60_000).toISOString().slice(0, 10);
}
