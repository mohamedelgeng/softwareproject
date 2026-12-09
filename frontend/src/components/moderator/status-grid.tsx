import type { DayStatus, RoomStatusRow } from "@/lib/moderator";

const CELL: Record<DayStatus, string> = {
  Available: "bg-success-soft text-success",
  Booked: "bg-accent text-on-brand",
  Blocked: "bg-[repeating-linear-gradient(135deg,var(--line)_0_4px,transparent_4px_8px)] text-muted",
  Unavailable: "bg-surface-2 text-muted/60",
};
const LETTER: Record<DayStatus, string> = { Available: "", Booked: "B", Blocked: "×", Unavailable: "–" };

export function StatusLegend() {
  return (
    <ul className="flex flex-wrap gap-4 text-xs text-muted">
      {(Object.keys(CELL) as DayStatus[]).map((s) => (
        <li key={s} className="flex items-center gap-1.5">
          <span className={`inline-flex h-4 w-4 items-center justify-center rounded text-[0.6rem] ring-1 ring-line ${CELL[s]}`}>{LETTER[s]}</span>
          {s === "Unavailable" ? "Not offered / sold out" : s}
        </li>
      ))}
    </ul>
  );
}

/**
 * HTL-08: each room's status per day — Available, Booked (with the reservation reference on
 * hover and for screen readers) or Blocked. Days outside the room's availability show as
 * not offered.
 */
export function StatusGrid({ rows, showNames = true }: { rows: RoomStatusRow[]; showNames?: boolean }) {
  const days = rows[0]?.days.map((d) => d.date) ?? [];
  if (!days.length) return null;
  const label = (day: string) => {
    const d = new Date(`${day}T00:00:00Z`);
    return { dow: d.toLocaleDateString("en-GB", { weekday: "narrow", timeZone: "UTC" }), dom: d.getUTCDate(), weekend: [0, 6].includes(d.getUTCDay()), month: d.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }) };
  };
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface p-4 shadow-card">
      <table className="border-separate border-spacing-1 text-xs">
        <thead>
          <tr>
            {showNames && <th className="sticky left-0 z-10 min-w-36 bg-surface pr-3 text-left font-medium text-muted">Room</th>}
            {days.map((day, i) => {
              const l = label(day);
              return (
                <th key={day} scope="col" className={`w-8 text-center font-normal ${l.weekend ? "text-accent-ink" : "text-muted"}`}>
                  {(i === 0 || l.dom === 1) && <span className="block text-[0.6rem] uppercase">{l.month}</span>}
                  <span className="block">{l.dow}</span>
                  <span className="block font-medium tabular-nums text-ink">{l.dom}</span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.room.id}>
              {showNames && (
                <th scope="row" className="sticky left-0 z-10 bg-surface pr-3 text-left align-middle font-medium text-ink">
                  {row.room.name}
                  <span className="block font-normal text-muted">
                    {row.room.roomCount} room{row.room.roomCount === 1 ? "" : "s"} · {row.room.type}
                  </span>
                </th>
              )}
              {row.days.map((d) => (
                <td key={d.date} title={`${d.date}: ${d.status}${d.reservationReference ? ` (${d.reservationReference})` : ""}`} className={`h-8 w-8 rounded text-center align-middle font-medium ${CELL[d.status]}`}>
                  <span aria-hidden>{LETTER[d.status]}</span>
                  <span className="sr-only">
                    {d.date} {d.status}
                    {d.reservationReference ? `, reservation ${d.reservationReference}` : ""}
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
