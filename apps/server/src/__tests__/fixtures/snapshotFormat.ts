import type { MaybeNumber } from 'ontime-types';

/**
 * A duration or time of day in full, from the raw milliseconds
 * Milliseconds show only when there are any, nothing is rounded
 */
export function formatMillis(millis: MaybeNumber): string {
  if (millis === null) return '-';
  const sign = millis < 0 ? '-' : '';
  const value = Math.abs(millis);
  const pad = (n: number, length = 2) => String(n).padStart(length, '0');
  const hours = Math.floor(value / 3_600_000);
  const clock = `${pad(hours)}:${pad(Math.floor(value / 60_000) % 60)}:${pad(Math.floor(value / 1000) % 60)}`;
  const ms = value % 1000;
  return `${sign}${clock}${ms ? `.${pad(ms, 3)}` : ''}`;
}

/** rows as text in aligned columns, so a change reads as a one line diff */
export function formatTable(rows: string[][]): string {
  const widths = rows[0].map((_, column) => Math.max(...rows.map((row) => row[column].length)));
  return rows
    .map((row) =>
      row
        .map((cell, column) => cell.padEnd(widths[column]))
        .join('  ')
        .trimEnd(),
    )
    .join('\n');
}
