import { duration, localDateTime } from "@/lib/format";

/** Route, local times at each airport (GEN-06) and duration for one flight. */
export function FlightTimes({
  departureCode,
  arrivalCode,
  departureLocal,
  arrivalLocal,
  durationMinutes,
}: {
  departureCode: string;
  arrivalCode: string;
  departureLocal: string;
  arrivalLocal: string;
  durationMinutes: number;
}) {
  // Calendar days between the local departure and arrival dates, e.g. +1 for an overnight flight.
  const dayShift = Math.round((Date.parse(arrivalLocal.slice(0, 10)) - Date.parse(departureLocal.slice(0, 10))) / 86_400_000);
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <div>
        <p className="text-lg font-semibold">{departureLocal.slice(11)}</p>
        <p className="text-xs text-muted">
          {departureCode} · {localDateTime(departureLocal).split(",")[0]}
        </p>
      </div>
      <div className="text-center text-xs text-muted">
        <p>{duration(durationMinutes)}</p>
        <p aria-hidden>———→</p>
      </div>
      <div>
        <p className="text-lg font-semibold">
          {arrivalLocal.slice(11)}
          {dayShift !== 0 && (
            <span className="ml-1 align-top text-xs font-normal text-warning" title="Arrival date differs from the departure date">
              {dayShift > 0 ? `+${dayShift}` : dayShift}
            </span>
          )}
        </p>
        <p className="text-xs text-muted">
          {arrivalCode} · {localDateTime(arrivalLocal).split(",")[0]}
        </p>
      </div>
      <p className="text-xs text-muted">Local times at each airport</p>
    </div>
  );
}
