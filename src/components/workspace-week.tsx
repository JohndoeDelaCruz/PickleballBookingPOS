import { addDays, formatDate, localDate } from "@/lib/booking";

type WeekProps = {
  date: string;
  min?: string;
  max?: string;
  onChange: (date: string) => void;
};

export function WorkspaceWeek({ date, min = "2000-01-01", max = "2100-12-31", onChange }: WeekProps) {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  const monday = addDays(date, -((weekday + 6) % 7));
  const today = localDate();

  return <div className="workspace-week" role="group" aria-label="Choose a day">
    {Array.from({ length: 7 }, (_, offset) => {
      const day = addDays(monday, offset);
      return <button key={day} type="button" aria-pressed={date === day}
        aria-current={day === today ? "date" : undefined}
        aria-label={formatDate(day, { dateStyle: "full" })}
        disabled={day < min || day > max}
        onClick={() => { if (date !== day) onChange(day); }}>
        <span>{formatDate(day, { weekday: "short" })}</span>
        <strong>{Number(day.slice(-2))}</strong>
      </button>;
    })}
  </div>;
}
