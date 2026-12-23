import { useEffect, useState } from "react";
import Shell from "./Shell";

const API = `${import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"}/api`;
type Row = Record<string, any>;
const get = async (path: string): Promise<any> => {
  const res = await fetch(API + path);
  if (!res.ok) throw new Error(`Could not load ${path}`);
  return res.json();
};
const tally = (list: Row[], key: (x: Row) => string) => {
  const out: Record<string, number> = {};
  list.forEach((x) => { const k = key(x); out[k] = (out[k] ?? 0) + 1; });
  return Object.entries(out).sort((a, b) => b[1] - a[1]);
};

export default function Intelligence({ moon }: { moon: string }) {
  const [base, setBase] = useState<Record<string, any> | null>(null);
  const [message, setMessage] = useState("Loading...");
  const [question, setQuestion] = useState("");
  const [chat, setChat] = useState<[string, string][]>([]);

  useEffect(() => {
    (async () => {
      const keys = ["rosters", "employees/", "brands", "processes", "brand-processes"];
      const list = await Promise.all(keys.map((k) => get(`/${k}`)));
      const roster = list[0][0];
      const [a, c, b] = roster ? await Promise.all(["assignments", "conflicts", "backup-recommendations?recommendation_status=PENDING"]
        .map((p) => get(`/rosters/${roster.id}/${p}`))) : [[], [], []];
      setBase({ ...Object.fromEntries(keys.map((k, i) => [k, list[i]])), roster, a, c, b });
      setMessage(roster ? "" : "No rosters yet.");
    })().catch((e) => setMessage(e.message));
  }, []);

  const rows = (k: string): Row[] => base?.[k] ?? [];
  const names = (k: string) => Object.fromEntries(rows(k).map((x) => [x.id, x.name ?? x.full_name]));
  const people = names("employees/"), brands = names("brands"), processes = names("processes");
  const work = Object.fromEntries(rows("brand-processes").map((x) => [x.id, `${brands[x.brand_id]} / ${processes[x.process_id]}`]));
  const open = rows("c").filter((c) => !c.resolved);
  const active = rows("employees/").filter((e) => e.is_active);
  const load = active.map((e) => [e.full_name as string, rows("a").filter((x) => x.employee_id === e.id).length] as [string, number])
    .sort((x, y) => y[1] - x[1]);
  const gaps = tally(open.filter((c) => String(c.conflict_type).includes("COVERAGE")), (c) => work[c.brand_process_id] ?? "Unknown");
  const idle = load.filter((l) => !l[1]).map((l) => l[0]);
  const roster = base?.roster;
  const period = roster ? `${roster.year}-${String(roster.month).padStart(2, "0")} v${roster.version}` : "none";
  const show = (list: [string, number][]) => list.slice(0, 5).map(([k, v]) => `${k}: ${v}`).join("; ") || "none";

  const answer = (q: string) => {
    const text = q.toLowerCase();
    const date = text.match(/\d{4}-\d{2}-\d{2}/)?.[0];
    const person = active.find((e) => text.includes(String(e.full_name).toLowerCase()));
    if (person) {
      const mine = rows("a").filter((x) => x.employee_id === person.id && (!date || x.work_date === date));
      return `${person.full_name} has ${mine.length} assignments${date ? ` on ${date}` : ""}. ${show(tally(mine, (x) => work[x.brand_process_id]))}`;
    }
    if (date) {
      const on = rows("a").filter((x) => x.work_date === date);
      return on.length ? `${date}: ${on.map((x) => `${people[x.employee_id]} (${work[x.brand_process_id]})`).join("; ")}` : `No assignments on ${date}.`;
    }
    if (/gap|understaff|coverage|short/.test(text)) return `Coverage gaps by brand / process: ${show(gaps)}`;
    if (/conflict|problem|issue/.test(text)) return `${open.length} open conflicts. ${show(tally(open, (c) => String(c.conflict_type).replace(/_/g, " ")))}`;
    if (/busy|workload|most/.test(text)) return `Most assignments: ${show(load)}`;
    if (/free|least|idle|unassigned/.test(text)) return idle.length ? `No assignments: ${idle.join(", ")}` : `Fewest assignments: ${show([...load].reverse())}`;
    return "I can answer about coverage gaps, conflicts, workload, unassigned people, an employee by full name, or a date written as YYYY-MM-DD.";
  };
  const ask = (q: string) => { if (q.trim() && !message) { setChat([...chat, [q, answer(q)]]); setQuestion(""); } };

  const total = rows("a").length;
  const top = load.slice(0, 5).reduce((s, l) => s + l[1], 0);
  const insights: [string, string][] = [
    ["Workload imbalance", load.length ? `Highest ${load[0][1]}, lowest ${load[load.length - 1][1]} assignments per active employee.` : "No data."],
    ["Understaffed brands / processes", show(gaps)],
    ["Allocation concentration", total ? `The five busiest people hold ${Math.round((100 * top) / total)}% of assignments.` : "No data."],
    ["Dates with most coverage gaps", show(tally(open.filter((c) => String(c.conflict_type).includes("COVERAGE")), (c) => c.work_date))],
    ["Validation", `Status: ${String(roster?.status ?? "none").replace(/_/g, " ")}. ${open.length} open conflicts.`],
  ];
  const actions: [string, string][] = [];
  gaps.slice(0, 5).forEach(([k, v]) => actions.push([`Review staffing for ${k}`, `It has ${v} open coverage gaps.`]));
  if (rows("b").length) actions.push(["Review backup suggestions in Resolution Lab", `${rows("b").length} are waiting for a decision.`]);
  if (open.length && !rows("b").length) actions.push(["Run Find backups in Resolution Lab", `${open.length} conflicts are open and no suggestion is pending.`]);
  if (idle.length) actions.push(["Check eligibility and allocations", `No assignments for: ${idle.join(", ")}.`]);

  return (
    <Shell title={moon} subtitle={`Rule-based, no AI model connected. Latest roster: ${period}`}>
      <p role="status">{message}</p>
      {moon === "ORBITAL Chat" ? <>
        <div className="bar">{["Coverage gaps", "Open conflicts", "Who has the most workload?", "Who is unassigned?"].map((q) =>
          <button key={q} disabled={!!message} onClick={() => ask(q)}>{q}</button>)}</div>
        {chat.map(([q, a], i) => <div key={i} className="card msg"><b>You: {q}</b><p>{a}</p></div>)}
        <div className="bar">
          <label style={{ flex: 1 }}>Question<input value={question} onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => e.key === "Enter" && ask(question)} /></label>
          <button className="primary" disabled={!!message} onClick={() => ask(question)}>Ask</button>
        </div>
      </> : !message && <div className="grid">
        {(moon === "Insights" ? insights : actions).map(([title, why]) =>
          {
            if (moon === "Insights") return <div key={title} className="card"><h2>{title}</h2><p>{why}</p></div>;
            const level = title.startsWith("Review staffing") ? "High" : title.startsWith("Check") ? "Low" : "Medium";
            const names = why.startsWith("No assignments for: ") ? why.slice(20, -1).split(", ") : [];
            return <div key={title} className={"card rec-card " + level}>
              <span className="badge">{level} priority</span><h2>{title}</h2>
              {names.length ? <><p>{names.length} people have no assignments:</p><div className="chips">{names.map((n) => <span key={n}>{n}</span>)}</div></> : <p>{why}</p>}
            </div>;
          })}
        {moon === "Recommendations" && !actions.length && <p className="muted">No actions suggested for this roster.</p>}
      </div>}
    </Shell>
  );
}