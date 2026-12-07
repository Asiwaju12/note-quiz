import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Bell, BookOpen, GraduationCap, Plus, Sparkles, Trash2, CheckCircle2, Clock3, ClipboardCheck } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { dayKey, newId, nowIso, useCollection } from "@/data/db";
import type { ScheduleEvent } from "@/data/models";
import { collection } from "@/data/db";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Overlay";
import { Card, EmptyState, Field, Input, PageHeader, Select } from "@/components/ui/primitives";
import { toast } from "@/components/ui/Toast";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function nextOccurrence(event: ScheduleEvent, from = new Date()): Date | null {
  const completed = new Set(event.completedDates ?? []);
  for (let offset = 0; offset <= 14; offset += 1) {
    const date = new Date(from);
    date.setDate(date.getDate() + offset);
    const key = dayKey(date);
    if (event.date && event.date !== key) continue;
    if (!event.date && !(event.daysOfWeek ?? []).includes(date.getDay())) continue;
    if (completed.has(key)) continue;
    const [hours, minutes] = event.startTime.split(":").map(Number);
    date.setHours(hours, minutes, 0, 0);
    if (date.getTime() >= from.getTime() - 60_000) return date;
  }
  return null;
}
function countdown(target: Date): string {
  const ms = Math.max(0, target.getTime() - Date.now());
  const days = Math.floor(ms / 86_400_000);
  const hours = Math.floor((ms % 86_400_000) / 3_600_000);
  const minutes = Math.floor((ms % 3_600_000) / 60_000);
  const seconds = Math.floor((ms % 60_000) / 1000);
  return days ? `${days}d ${hours}h ${minutes}m` : [hours, minutes, seconds].map(n => String(n).padStart(2, "0")).join(":");
}

export default function SmartSchedule() {
  const events = useCollection<ScheduleEvent>("scheduleEvents");
  const navigate = useNavigate();
  const [kind, setKind] = useState<"class" | "study" | "exam">("study");
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [location, setLocation] = useState("");
  const [date, setDate] = useState(dayKey());
  const [time, setTime] = useState("16:00");
  const [duration, setDuration] = useState("45");
  const [reminder, setReminder] = useState("10");
  const [weekly, setWeekly] = useState(true);
  const [days, setDays] = useState<number[]>([1,2,3,4,5]);
  const [now, setNow] = useState(Date.now());
  const [reflectionExam, setReflectionExam] = useState<ScheduleEvent | null>(null);
  const [examOutcome, setExamOutcome] = useState<"good" | "okay" | "difficult" | "">("");
  const [examReflection, setExamReflection] = useState("");
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  const ordered = useMemo(() => events.filter(e => e.enabled).map(e => ({ event: e, next: nextOccurrence(e) })).filter(x => x.next).sort((a,b) => a.next!.getTime()-b.next!.getTime()), [events, now]);
  const upcoming = ordered[0];
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !subject.trim() || (weekly && !days.length)) return;
    const event: ScheduleEvent = {
      id: newId("schedule"), title: title.trim(), subject: subject.trim(), topic: topic.trim(), location: kind === "exam" ? location.trim() : undefined,
      kind, date: weekly ? undefined : date, daysOfWeek: weekly ? days : undefined,
      startTime: time, durationMinutes: Number(duration), reminderMinutes: Number(reminder),
      enabled: true, completedDates: [], createdAt: nowIso(), updatedAt: nowIso(),
    };
    collection<ScheduleEvent>("scheduleEvents").put(event);
    setTitle(""); setTopic(""); setLocation("");
    toast(kind === "study" ? "Study session added" : kind === "exam" ? "Exam added" : "Class added", { description: "Your timetable has been updated." });
  };
  const toggleDay = (day: number) => setDays(current => current.includes(day) ? current.filter(d => d !== day) : [...current, day].sort());
  const complete = (event: ScheduleEvent) => {
    const occurrence = nextOccurrence(event);
    if (!occurrence) return;
    const key = dayKey(occurrence);
    collection<ScheduleEvent>("scheduleEvents").patch(event.id, { completedDates: [...new Set([...(event.completedDates ?? []), key])], updatedAt: nowIso() });
    toast(event.kind === "exam" ? "Exam completed" : "Session completed", { description: `${event.subject} has been marked as complete.` });
    if (event.kind === "exam") {
      setExamOutcome("");
      setExamReflection("");
      setReflectionExam(event);
    }
  };
  const closeReflection = () => setReflectionExam(null);
  const continueReflection = () => {
    if (!reflectionExam || !examOutcome) return;
    const outcomeText = examOutcome === "good" ? "It went well" : examOutcome === "okay" ? "It was okay" : "It was difficult";
    const prompt = examOutcome === "good"
      ? `I just finished my ${reflectionExam.subject} exam (${reflectionExam.title}). ${outcomeText}. Please congratulate me warmly and recognise my effort. Then ask whether there was anything I was unsure about, and offer to help me strengthen it without taking away from this achievement. My notes: ${examReflection.trim() || "I haven't added details yet."}`
      : `I just finished my ${reflectionExam.subject} exam (${reflectionExam.title}). ${outcomeText}. Be kind and encouraging, not judgmental. Help me reflect on what I didn't understand, which topics or question types I struggled with, and what I may have answered incorrectly. Ask one question at a time, then help me practise those weak areas and make a plan for the next exam. My notes: ${examReflection.trim() || "I haven't added details yet."}`;
    closeReflection();
    navigate("/ai?prompt=" + encodeURIComponent(prompt));
  };
  return <>
  <Modal open={Boolean(reflectionExam)} onClose={closeReflection} title="How did your exam go?" description={reflectionExam ? `Well done for completing ${reflectionExam.subject}. Let's reflect and decide what to do next.` : undefined} footer={<><Button variant="secondary" onClick={closeReflection}>Not now</Button><Button disabled={!examOutcome} onClick={continueReflection}>Continue with Recall AI</Button></>}>
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-3">
        {([{value:"good",label:"It went well",hint:"I feel good about it"},{value:"okay",label:"It was okay",hint:"Some parts were tricky"},{value:"difficult",label:"It was difficult",hint:"I struggled quite a bit"}] as const).map(option => <button key={option.value} type="button" aria-pressed={examOutcome===option.value} onClick={()=>setExamOutcome(option.value)} className={`rounded-xl border p-3 text-left transition-colors ${examOutcome===option.value ? "border-accent bg-accent-softer" : "border-border hover:border-accent/50"}`}><span className="block text-sm font-semibold">{option.label}</span><span className="mt-1 block text-xs text-muted">{option.hint}</span></button>)}
      </div>
      <label className="block text-sm font-medium" htmlFor="exam-reflection">What felt easy or difficult? (optional)</label>
      <textarea id="exam-reflection" value={examReflection} onChange={e=>setExamReflection(e.target.value)} rows={3} placeholder="For example: I understood the first section, but struggled with calculations…" className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"/>
      {examOutcome === "good" && <p className="rounded-xl bg-accent-softer p-3 text-sm text-accent-text">You did it! Take a moment to be proud of yourself. Recall can celebrate with you and help polish anything that still feels uncertain.</p>}
      {(examOutcome === "okay" || examOutcome === "difficult") && <p className="rounded-xl bg-surface-2 p-3 text-sm text-muted">No judgement. We'll identify the difficult parts together, practise them, and make the next exam feel easier.</p>}
    </div>
  </Modal>
  <div className="space-y-5">
    <PageHeader title="Smart timetable" description="Bring your lectures, exams and personal study sessions together." />
    {upcoming ? <Card className="overflow-hidden border-accent/30 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-xs font-semibold uppercase tracking-wide text-accent-text">Coming up next</p><h2 className="mt-1 text-xl font-semibold">{upcoming.event.subject}</h2><p className="mt-1 text-sm text-muted">{upcoming.event.title}{upcoming.event.topic ? " · " + upcoming.event.topic : ""}{upcoming.event.kind === "exam" && upcoming.event.location ? " · Venue: " + upcoming.event.location : ""}</p></div>
        <div className="text-right"><p className="text-xs text-muted">Starts in</p><p className="font-mono text-2xl font-semibold tabular-nums">{countdown(upcoming.next!)}</p><p className="text-xs text-subtle">{upcoming.next!.toLocaleString([], { weekday:"short", month:"short", day:"numeric", hour:"numeric", minute:"2-digit" })}</p></div>
      </div>
      {upcoming.event.kind !== "class" && <Button className="mt-4" onClick={() => navigate("/ai?prompt=" + encodeURIComponent(`Help me study ${upcoming.event.subject}${upcoming.event.topic ? ": " + upcoming.event.topic : ""}. Explain it step by step, then test my understanding with practice questions.`))}><Sparkles className="mr-2 h-4 w-4" />Study with Recall AI</Button>}
    </Card> : <Card className="p-5 text-sm text-muted">No upcoming events yet. Add a class, exam or study session to start your countdown.</Card>}
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.85fr)]">
      <Card className="p-5">
        <div className="mb-4 flex items-center gap-2"><Plus className="h-5 w-5 text-accent-text"/><h2 className="font-semibold">Add to timetable</h2></div>
        <form onSubmit={add} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant={kind === "study" ? "primary" : "secondary"} onClick={() => setKind("study")}><BookOpen className="mr-1 h-4 w-4"/>Study session</Button>
            <Button type="button" variant={kind === "class" ? "primary" : "secondary"} onClick={() => {setKind("class");setWeekly(true);}}><GraduationCap className="mr-1 h-4 w-4"/>Class / lecture</Button>
            <Button type="button" variant={kind === "exam" ? "primary" : "secondary"} onClick={() => {setKind("exam");setWeekly(false);}}><ClipboardCheck className="mr-1 h-4 w-4"/>Exam</Button>
          </div>
          <Field label={kind === "study" ? "Session name" : kind === "exam" ? "Exam name" : "Class name"}>{(id) => (<Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={kind === "study" ? "Evening revision" : kind === "exam" ? "JUPEB Biology exam" : "Lecture"} required />)}</Field>
          <Field label="Subject">{(id) => (<Input id={id} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Biology" required />)}</Field>
          {kind === "exam" && <Field label="Exam location / venue">{(id) => (<Input id={id} value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Main Hall, Block B, Room 12" />)}</Field>}
          {kind !== "class" && <Field label="Topic (optional)">{(id) => (<Input id={id} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Cell division" />)}</Field>}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={weekly} onChange={e=>setWeekly(e.target.checked)} className="accent-current"/> Repeat every week</label>
          {weekly ? <div><p className="mb-2 text-xs font-medium text-muted">Repeat on</p><div className="flex flex-wrap gap-1.5">{DAYS.map((day,i)=><button key={day} type="button" aria-pressed={days.includes(i)} onClick={()=>toggleDay(i)} className={`rounded-lg px-3 py-2 text-xs font-semibold ${days.includes(i) ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted"}`}>{day}</button>)}</div></div> : <Field label="Date">{(id) => (<Input id={id} type="date" min={dayKey()} value={date} onChange={(e) => setDate(e.target.value)} required />)}</Field>}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start time">{(id) => (<Input id={id} type="time" value={time} onChange={(e) => setTime(e.target.value)} required />)}</Field>
            <Field label="Duration">{(id) => (<Select id={id} value={duration} onChange={(e) => setDuration(e.target.value)}><option value="20">20 minutes</option><option value="30">30 minutes</option><option value="45">45 minutes</option><option value="60">1 hour</option><option value="90">90 minutes</option><option value="120">2 hours</option></Select>)}</Field>
          </div>
          {kind !== "class" && <Field label="Remind me before">{(id) => (<Select id={id} value={reminder} onChange={(e) => setReminder(e.target.value)}><option value="0">At start time</option><option value="5">5 minutes</option><option value="10">10 minutes</option><option value="15">15 minutes</option><option value="30">30 minutes</option><option value="60">1 hour</option></Select>)}</Field>}
          <Button type="submit" block disabled={!title.trim() || !subject.trim() || (weekly && !days.length)}>Save to timetable</Button>
        </form>
      </Card>
      <Card className="p-5">
        <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Upcoming schedule</h2><Button size="sm" variant="secondary" onClick={async()=>{if (!("Notification" in window)) { toast("Notifications unavailable",{tone:"error"}); return; } const result=await Notification.requestPermission(); toast(result==="granted"?"Reminders enabled":"Notifications not enabled",{tone:result==="granted"?"success":"warning",description:result==="granted"?"Recall can show study reminders while the app is open.":"Allow notifications in your browser settings."});}}><Bell className="mr-1 h-4 w-4"/>Enable reminders</Button></div>
        {!ordered.length ? <EmptyState icon={<CalendarDays className="h-6 w-6"/>} title="Your timetable is empty" description="Add your weekly classes and personal study sessions here."/> : <ul className="space-y-2">{ordered.slice(0,12).map(({event,next})=><li key={event.id} className="rounded-xl border border-border p-3">
          <div className="flex items-start gap-2"><span className="mt-0.5 text-accent-text">{event.kind==="study"?<BookOpen className="h-4 w-4"/>:event.kind==="exam"?<ClipboardCheck className="h-4 w-4"/>:<GraduationCap className="h-4 w-4"/>}</span><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{event.subject} · {event.title}</p><p className="mt-0.5 text-xs text-muted">{event.kind==="study"?"Study session":event.kind==="exam"?"Exam":"Class"} · {next!.toLocaleString([], {weekday:"short",month:"short",day:"numeric"})} at {event.startTime} · {event.durationMinutes} min</p>{event.topic&&<p className="mt-1 text-xs text-subtle">Topic: {event.topic}</p>}{event.kind === "exam" && event.location && <p className="mt-1 text-xs text-muted">Venue: {event.location}</p>}</div><button type="button" onClick={()=>collection<ScheduleEvent>("scheduleEvents").remove(event.id)} aria-label="Delete timetable event" className="rounded-lg p-1.5 text-subtle hover:text-danger"><Trash2 className="h-4 w-4"/></button></div>
          <div className="mt-3 flex flex-wrap gap-2">{event.kind!=="class"&&<Button size="sm" onClick={()=>navigate("/ai?prompt="+encodeURIComponent(`Help me prepare for my ${event.subject} ${event.kind==="exam"?"exam":"study session"}${event.topic?": "+event.topic:""}. Create a focused revision plan, explain the key ideas, and test me with practice questions.`))}><Sparkles className="mr-1 h-3.5 w-3.5"/>{event.kind==="exam"?"Prepare with Recall AI":"Start with Recall AI"}</Button>}<Button size="sm" variant="secondary" onClick={()=>complete(event)}><CheckCircle2 className="mr-1 h-3.5 w-3.5"/>Mark done</Button></div>
        </li>)}</ul>}
      </Card>
    </div>
    <p className="flex items-start gap-2 text-xs text-subtle"><Clock3 className="mt-0.5 h-3.5 w-3.5 shrink-0"/>Countdowns update while Recall is open. Browser reminders require notification permission; reminders when the app is fully closed need a server-side scheduler and are a separate next step.</p>
  </div>;
  </>;
}
