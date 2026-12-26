import { weekDays, type ScheduleBlock, type ScheduleOverride } from "./schedule";

export function dayLabel(days: number[]) {
  if (!days.length) return "No days selected";
  if (days.length === 7) return "Every day";
  const sorted = [...days].sort((a, b) => a - b);
  const labels = sorted.map(day => weekDays[day - 1].slice(0, 3));
  return sorted.length > 1 && sorted.at(-1)! - sorted[0] === sorted.length - 1
    ? labels[0] + " – " + labels.at(-1)
    : labels.join(", ");
}

// Keep the actual block IDs so clicking a rate always opens the right editor.
export function schedulePreview(blocks: ScheduleBlock[], period?: ScheduleOverride) {
  const days = [1, 2, 3, 4, 5, 6, 7];
  const start = Date.parse(period?.start_date ?? "");
  const end = Date.parse(period?.end_date ?? "");
  const count = (end - start) / 86400000 + 1;
  const first = new Date(start).getUTCDay() || 7;
  const groups = new Map<string, { days: number[]; blocks: ScheduleBlock[] }>();
  const overlaps = new Set<string>();
  const ordered = [...blocks].sort((a, b) => a.start - b.start);
  for (const day of days) {
    const rows = ordered.filter(block => block.days.includes(day) && block.end > block.start);
    let latest: ScheduleBlock | undefined;
    for (const row of rows) {
      if (latest && row.start < latest.end) {
        overlaps.add(latest.id);
        overlaps.add(row.id);
      }
      if (!latest || row.end > latest.end) latest = row;
    }
    // The weekly rules are validated in full, but a short override only previews its dates.
    if (count > 0 && count < 7 && (day - first + 7) % 7 >= count) continue;
    const key = rows.map(row => row.id).join(",");
    const group = groups.get(key);
    if (group) group.days.push(day);
    else groups.set(key, { days: [day], blocks: rows });
  }
  return { groups: [...groups.values()], overlaps };
}
