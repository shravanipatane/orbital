import { useEffect, useState } from "react";
import Shell from "./Shell";

const API = `${import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"}/api`;
type Row = Record<string, any>;
const send = async (path: string, method: string, body?: object) => {
  const res = await fetch(API + path, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  if (!res.ok) {
    const detail = (await res.json().catch(() => null))?.detail;
    throw new Error(typeof detail === "string" ? detail : "Change was not saved.");
  }
};
const get = async (path: string) => {
  const res = await fetch(API + path);
  if (!res.ok) throw new Error(`Could not load ${path}`);
  return res.json();
};
const css = `
.ws .sm th:first-child, .ws .sm td:first-child { position: sticky; left: 0; background: #151b40; z-index: 1; min-width: 190px; }
.ws .sm thead th:first-child { z-index: 2; }
.ws .sm td { padding: 4px; }
.ws .cell { display: block; width: 130px; font-size: 11px; text-align: left; white-space: normal; line-height: 1.3; }
.ws .assigned { background: #312e81; border-color: #6366f1; }
.ws .off { background: #1f2440; color: #a5adcf; }
.ws .leave { background: #831843; }
.ws .comp { background: #134e4a; }
.ws .holiday { background: #713f12; }
.ws .free { border: 1px dashed #f59e0b; color: #fbbf24; }
.ws .warn { border: 2px solid #f43f5e; }
.ws .dim { opacity: .3; }`;
const LEGEND = [["assigned", "Assigned"], ["off", "Weekly off"], ["leave", "Leave"], ["comp", "Comp-off"], ["holiday", "Holiday"], ["free", "Unassigned"], ["warn", "Conflict"]];
const within = (day: string, from?: string | null, to?: string | null) => (!from || from <= day) && (!to || to >= day);

export default function ScheduleMatrix() {
  const [base, setBase] = useState<Record<string, Row[]> | null>(null);
  const [id, setId] = useState(0);
  const [data, setData] = useState({ a: [] as Row[], c: [] as Row[], s: [] as Row[] });
  const [view, setView] = useState("people");
  const [person, setPerson] = useState(0);
  const [tick, setTick] = useState(0);
  const [work2, setWork2] = useState("");
  const [f, setF] = useState({ search: "", pod: "", brand: "", process: "" });
  const [picked, setPicked] = useState<Row | null>(null);
  const [message, setMessage] = useState("Loading...");

  useEffect(() => {
    const keys = ["rosters", "employees/", "pods", "brands", "processes", "brand-processes", "weekly-offs", "leaves", "holidays", "comp-offs"];
    Promise.all(keys.map((k) => get(`/${k}`))).then((list) => {
      setBase(Object.fromEntries(keys.map((k, i) => [k, list[i]])));
      setId(list[0][0]?.id ?? 0);
      setMessage(list[0].length ? "" : "No rosters yet. Generate one in Monthly Planner.");
    }).catch((e) => setMessage(e.message));
  }, []);
  useEffect(() => {
    if (!id) return;
    let live = true;
    setData({ a: [], c: [], s: [] }); setPicked(null); setMessage("Loading...");
    Promise.all([get(`/rosters/${id}/assignments`), get(`/rosters/${id}/conflicts`), get(`/rosters/${id}/coverage`)])
      .then(([a, c, v]) => { if (live) { setData({ a, c, s: v.slots }); setMessage(""); } })
      .catch((e) => { if (live) setMessage(e.message); });
    return () => { live = false; };
  }, [id, tick]);

  const list = (k: string) => base?.[k] ?? [];
  const names = (k: string) => Object.fromEntries(list(k).map((x) => [x.id, x.name]));
  const pods = names("pods"), brands = names("brands"), processes = names("processes");
  const work = Object.fromEntries(list("brand-processes").map((x) => [x.id, x]));
  const label = (w: number) => `${brands[work[w]?.brand_id] ?? "?"} / ${processes[work[w]?.process_id] ?? "?"}`;
  const match = (w: number) => (!f.brand || String(work[w]?.brand_id) === f.brand) && (!f.process || String(work[w]?.process_id) === f.process);

  const rosters = list("rosters");
  const roster = rosters.find((r) => r.id === id);
  const days: string[] = roster ? Array.from({ length: new Date(roster.year, roster.month, 0).getDate() },
    (_, i) => `${roster.year}-${String(roster.month).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`) : [];

  const cells: Record<string, Row[]> = {};
  const load: Record<number, number> = {};
  data.a.forEach((x) => { (cells[`${x.employee_id}|${x.work_date}`] ??= []).push(x); load[x.employee_id] = (load[x.employee_id] ?? 0) + 1; });
  const issues: Record<string, string[]> = {};
  data.c.forEach((x) => { if (!x.resolved && x.employee_id) (issues[`${x.employee_id}|${x.work_date}`] ??= []).push(x.message); });

  const people = list("employees/").filter((e) => (e.is_active || load[e.id]) &&
    `${e.full_name} ${e.employee_code}`.toLowerCase().includes(f.search.toLowerCase()) &&
    (!f.pod || String(e.pod_id) === f.pod) &&
    ((!f.brand && !f.process) || data.a.some((x) => x.employee_id === e.id && match(x.brand_process_id))));

  const cell = (e: Row, day: string) => {
    const mine = cells[`${e.id}|${day}`] ?? [];
    const notes = issues[`${e.id}|${day}`] ?? [];
    const iso = new Date(`${day}T00:00:00`).getDay() || 7;
    const leave = list("leaves").find((l) => l.employee_id === e.id && l.status === "APPROVED" && within(day, l.start_date, l.end_date));
    const comp = list("comp-offs").find((c) => c.employee_id === e.id && c.used_on === day);
    const off = list("weekly-offs").some((w) => w.employee_id === e.id && w.day_of_week === iso && within(day, w.effective_from, w.effective_until));
    const holiday = list("holidays").find((h) => h.holiday_date === day && !h.is_optional);
    const [kind, title] = mine.length ? ["assigned", mine.map((x) => label(x.brand_process_id)).join(", ")]
      : leave ? ["leave", `Leave (${leave.leave_type})`]
      : comp ? ["comp", "Comp-off"]
      : off ? ["off", "Weekly off"]
      : holiday ? ["holiday", holiday.name]
      : ["free", "Unassigned"];
    const extra = mine.length ? [leave && "On approved leave", off && "Assigned on weekly off", holiday && `Holiday: ${holiday.name}`].filter(Boolean) as string[] : [];
    const dim = (f.brand || f.process) && !mine.some((x) => match(x.brand_process_id));
    return { kind, title, notes: [...notes, ...extra], mine, css: `cell ${kind}${notes.length || leave && mine.length ? " warn" : ""}${dim ? " dim" : ""}` };
  };

  const change = async (task: () => Promise<void>) => {
    try { await task(); setTick((t) => t + 1); } catch (e) { setMessage((e as Error).message); }
  };
  const slots = Object.fromEntries(data.s.map((s) => [`${s.brand_process_id}|${s.work_date}`, s]));
  const nameOf = Object.fromEntries(list("employees/").map((e) => [e.id, e.full_name]));
  const rowsShown = list("brand-processes").filter((b) => match(b.id) && data.s.some((s) => s.brand_process_id === b.id) &&
    (!f.pod || data.a.some((x) => x.brand_process_id === b.id && String(list("employees/").find((e) => e.id === x.employee_id)?.pod_id) === f.pod)));
  const one = list("employees/").find((e) => e.id === person) ?? people[0];

  const choose = (name: "pod" | "brand" | "process", map: Row) =>
    <label>{name}<select value={f[name]} onChange={(e) => setF({ ...f, [name]: e.target.value })}>
      <option value="">All</option>{Object.entries(map).map(([k, v]) => <option key={k} value={k}>{String(v)}</option>)}
    </select></label>;
  const step = (by: number) => {
    const months = [...new Set(rosters.map((r) => r.year * 12 + r.month))].sort((a, b) => a - b);
    const next = roster && months[months.indexOf(roster.year * 12 + roster.month) + by];
    const found = rosters.find((r) => r.year * 12 + r.month === next);
    return { disabled: !found, onClick: () => found && setId(found.id) };
  };

  return (
    <Shell title="Schedule Matrix" subtitle="Who works where on each day of the month">
      <style>{css}</style>
      <div className="card bar">
        <label>View<select value={view} onChange={(e) => { setView(e.target.value); setPicked(null); }}>
          <option value="people">Company / pod roster</option><option value="work">Brand / process coverage</option><option value="one">One employee</option>
        </select></label>
        {view === "one" && <label>Person<select value={one?.id ?? 0} onChange={(e) => setPerson(Number(e.target.value))}>
          {people.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
        </select></label>}
        <button {...step(-1)}>Previous month</button>
        <label>Month and version<select value={id} onChange={(e) => setId(Number(e.target.value))}>
          {rosters.map((r) => <option key={r.id} value={r.id}>{r.year}-{String(r.month).padStart(2, "0")} v{r.version} {r.status.replace(/_/g, " ")}</option>)}
        </select></label>
        <button {...step(1)}>Next month</button>
        <label>Employee<input value={f.search} onChange={(e) => setF({ ...f, search: e.target.value })} placeholder="Name or code" /></label>
        {choose("pod", pods)}{choose("brand", brands)}{choose("process", processes)}
        {id > 0 && <a href={`${API}/rosters/${id}/export.csv`}>Export CSV</a>}
      </div>
      <p role="status">{message}</p>
      <div className="grid">
        {[["Assignments", data.a.length], ["People shown", people.length], ["Open conflicts", data.c.filter((x) => !x.resolved).length]].map(([k, v]) =>
          <div key={k} className="card stat"><span className="muted">{k}</span><b>{v}</b></div>)}
      </div>
      <div className="bar">{LEGEND.map(([k, v]) => <span key={k} className={`badge ${k}`}>{v}</span>)}</div>
      {picked && <div className="card">
        <b>{picked.who} | {picked.day}</b><p>{picked.title}</p>
        {picked.mine.map((x: Row) => <p key={x.id} className="muted">{label(x.brand_process_id)}: {x.allocation_percent}% ({x.source})</p>)}
        {picked.notes.map((n: string, i: number) => <p key={i}>{n}</p>)}
        {picked.mine.map((x: Row) => <button key={`r${x.id}`} className="danger" onClick={() => window.confirm("Remove this assignment?") && change(() => send(`/rosters/${id}/assignments/${x.id}`, "DELETE"))}>Remove {label(x.brand_process_id)}</button>)}
        <div className="bar">
          <label>Add assignment<select value={work2} onChange={(e) => setWork2(e.target.value)}>
            <option value="">Choose allocation</option>
            {list("brand-processes").map((b) => <option key={b.id} value={b.id}>{label(b.id)}</option>)}
          </select></label>
          <button disabled={!work2} onClick={() => change(() => send(`/rosters/${id}/assignments`, "POST", { work_date: picked.day, brand_process_id: Number(work2), employee_id: picked.employee }))}>Save and validate</button>
        </div>
        <button onClick={() => setPicked(null)}>Close details</button>
      </div>}
      {view === "work" && <div className="scroll sm"><table>
        <thead><tr><th>Brand / process</th>{days.map((d) => <th key={d}>{Number(d.slice(8))}</th>)}</tr></thead>
        <tbody>{rowsShown.map((b) => <tr key={b.id}><td><b>{label(b.id)}</b></td>
          {days.map((d) => {
            const s = slots[`${b.id}|${d}`];
            if (!s) return <td key={d}><span className="cell off">Closed</span></td>;
            const who = s.employee_ids.map((i: number) => nameOf[i]).join(", ");
            return <td key={d}><span className={`cell ${s.employee_ids.length < s.required ? "warn" : "assigned"}`}>{s.employee_ids.length}/{s.required} {who || "No cover"}</span></td>;
          })}
        </tr>)}</tbody>
      </table></div>}
      {view === "one" && one && <div className="scroll"><table>
        <thead><tr><th>Date</th><th>Status</th><th>Notes</th></tr></thead>
        <tbody>{days.map((d) => { const c = cell(one, d); return <tr key={d}>
          <td>{new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</td>
          <td><button className={c.css} onClick={() => setPicked({ ...c, who: one.full_name, employee: one.id, day: d })}>{c.title}</button></td>
          <td>{c.notes.join("; ")}</td></tr>; })}</tbody>
      </table></div>}
      {view === "people" && <div className="scroll sm"><table>
        <thead><tr><th>Employee</th>{days.map((d) => <th key={d}>{new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric" })}</th>)}</tr></thead>
        <tbody>{people.map((e) => <tr key={e.id}>
          <td><b>{e.full_name}</b><br /><span className="muted">{e.employee_code} | {pods[e.pod_id] ?? "No pod"}<br />{e.designation} | {load[e.id] ?? 0} assigned</span></td>
          {days.map((d) => {
            const c = cell(e, d);
            return <td key={d}><button className={c.css} style={c.kind === "assigned" ? { background: `hsl(${(c.mine[0].brand_process_id * 67) % 360} 55% 28%)`, borderColor: `hsl(${(c.mine[0].brand_process_id * 67) % 360} 75% 60%)` } : undefined} title={[c.title, ...c.notes].join("\n")} onClick={() => setPicked({ ...c, who: e.full_name, employee: e.id, day: d })}>{c.title}</button></td>;
          })}
        </tr>)}</tbody>
      </table></div>}
    </Shell>
  );
}