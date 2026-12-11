/**
 * FLT-28: the seat layout of a flight, derived from its cabins' seat counts.
 * Cabins run front to back (First, Business, Premium Economy, Economy) and rows are
 * numbered continuously, so a flight with 8 First seats and 24 Business seats has
 * First rows 1-4 and Business rows 5-10. A last row may be partly filled.
 */
const CABIN_ORDER = ['First', 'Business', 'Premium Economy', 'Economy'];
const LETTERS: Record<string, string[]> = {
  First: ['A', 'F'],
  Business: ['A', 'C', 'D', 'F'],
  'Premium Economy': ['A', 'B', 'C', 'D', 'E', 'F'],
  Economy: ['A', 'B', 'C', 'D', 'E', 'F'],
};

export type CabinSeatMap = {
  category: string;
  letters: string[];
  /** The aisle comes after this many seats in a row. */
  aisleAfter: number;
  rows: Array<{ row: number; seats: string[] }>;
};

export function seatMap(cabins: Array<{ category: string; seatCount: number }>): CabinSeatMap[] {
  const ordered = [...cabins].sort((a, b) => CABIN_ORDER.indexOf(a.category) - CABIN_ORDER.indexOf(b.category));
  let nextRow = 1;
  return ordered.map((cabin) => {
    const letters = LETTERS[cabin.category] ?? LETTERS.Economy;
    const rows: CabinSeatMap['rows'] = [];
    for (let left = cabin.seatCount; left > 0; left -= letters.length) {
      const row = nextRow++;
      rows.push({ row, seats: letters.slice(0, Math.min(left, letters.length)).map((letter) => `${row}${letter}`) });
    }
    return { category: cabin.category, letters, aisleAfter: letters.length / 2, rows };
  });
}

export function cabinSeats(cabins: Array<{ category: string; seatCount: number }>, category: string): Set<string> {
  const cabin = seatMap(cabins).find((item) => item.category === category);
  return new Set(cabin ? cabin.rows.flatMap((row) => row.seats) : []);
}
