import { useEffect, useRef } from "react";
import { useCollection } from "@/data/db";
import type { ScheduleEvent } from "@/data/models";
import { dayKey } from "@/data/db";
import { toast } from "@/components/ui/Toast";

function occurrence(event: ScheduleEvent, now: Date): Date | null {
  for (let offset=0; offset<=1; offset++) {
    const date = new Date(now); date.setDate(date.getDate()+offset);
    const key = dayKey(date);
    if (event.date && event.date !== key) continue;
    if (!event.date && !(event.daysOfWeek ?? []).includes(date.getDay())) continue;
    if ((event.completedDates ?? []).includes(key)) continue;
    const [h,m] = event.startTime.split(":").map(Number);
    date.setHours(h,m,0,0);
    if (date.getTime() < now.getTime() - 60_000) continue;
    return date;
  }
  return null;
}
export function StudyScheduleWatcher() {
  const events = useCollection<ScheduleEvent>("scheduleEvents");
  const seen = useRef(new Set<string>());
  useEffect(() => {
    const check = () => {
      const now = new Date();
      for (const event of events) {
        if (!event.enabled || event.kind !== "study") continue;
        const start = occurrence(event, now);
        if (!start) continue;
        const fireAt = start.getTime() - event.reminderMinutes * 60_000;
        const key = event.id + ":" + dayKey(start);
        if (now.getTime() < fireAt || now.getTime() >= fireAt + 60_000 || seen.current.has(key)) continue;
        seen.current.add(key);
        try {
          const stored = JSON.parse(localStorage.getItem("recall.study-reminders.seen") || "[]") as string[];
          if (stored.includes(key)) continue;
          localStorage.setItem("recall.study-reminders.seen", JSON.stringify([...stored.slice(-100), key]));
        } catch { /* In-memory dedupe remains available. */ }
        const message = `It's time to study ${event.subject}${event.topic ? " — " + event.topic : ""}. Open Recall AI and let's get started.`;
        toast("Time to study!", { description: message, duration: 12000 });
        if ("Notification" in window && Notification.permission === "granted") {
          try { new Notification("Time to study · Recall Quiz", { body: message, icon: "/favicon.ico", tag: key }); } catch { /* Browser notification may be unavailable in this context. */ }
        }
      }
    };
    check();
    const timer = window.setInterval(check, 15_000);
    return () => window.clearInterval(timer);
  }, [events]);
  return null;
}
