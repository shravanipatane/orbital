import { useEffect, useState } from "react";
import Shell from "./Shell";

const API = `${import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"}/api`;
type Row = Record<string, any>;
const get = async (path: string): Promise<any> => {
  const res = await fetch(API + path);
  if (!res.ok) throw new Error(`Could not load ${path}`);
  return res.json();
};
function save(name: string, rows: Row[]) {
  const safe = (v: unknown) => {
    const s = String(v ?? "");
    return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`;
  };
  const keys = Object.keys(rows[0]);
  const body = [keys, ...rows.map((r) => keys.map((k) => r[k]))].map((line) => line.map(safe).join(",")).join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(["\ufeff" + body], { type: "text/csv" }));
  link.download = `${name}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}
const count = (list: Row[], key: (x: Row) => string) => {
  const out: Record<string, number> = {};
  list.forEach((x) => { const k = key(x); out[k] = (out[k] ?? 0) + 1; });
  return Object.entries(out).sort((a, b) => b[1] - a[1]);
};

export default function Observatory({ moon }: { moon: string }) {
  const [base, setBase] = useState<Record<string, Row[]> | null>(null);
  const [id, setId] = useState(0);
  const [data, setData] = useState({ a: [] as Row[], c: [] as Row[], v: null as Row | null });
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("Loading...");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const keys = ["rosters", "employees/", "pods", "brands", "processes", "brand-processes", "allocations", "weekly-offs", "leaves"];
    Promise.all(keys.map((k) => get(`/${k}`))).then((list) => {
      setBase(Object.fromEntries(keys.map((k, i) => [k, list[i]])));
      setId((now) => now || (list[0][0]?.id ?? 0));
      setMessage(list[0].length ? "" : "No rosters yet.");
    }).catch((e) => setMessage(e.message));
  }, [tick]);
  useEffect(() => {
    if (!id) return;
    let live = true;
    setData({ a: [], c: [], v: null }); setMessage("Loading...");
    Promise.all([get(`/rosters/${id}/assignments`), get(`/rosters/${id}/conflicts`), get(`/rosters/${id}/coverage`)])
      .then(([a, c, v]) => { if (live) { setData({ a, c, v }); setMessage(""); } })
      .catch((e) => { if (live) setMessage(e.message); });
    return () => { live = false; };
  }, [id, tick]);

  const list = (k: string) => base?.[k] ?? [];
  const map = (k: string) => Object.fromEntries(list(k).map((x) => [x.id, x.name ?? x.full_name]));
  const pods = map("pods"), brands = map("brands"), processes = map("processes"), people = map("employees/");
  const work = Object.fromEntries(list("brand-processes").map((x) => [x.id, `${brands[x.brand_id]} / ${processes[x.process_id]}`]));
  const active = list("employees/").filter((e) => e.is_active);
  const roster = list("rosters").find((r) => r.id === id);
  const days = roster ? Array.from({ length: new Date(roster.year, roster.month, 0).getDate() },
    (_, i) => `${roster.year}-${String(roster.month).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`) : [];

  const perf: Row[] = active.map((e) => {
    const available = days.filter((d) => {
      const iso = new Date(`${d}T00:00:00`).getDay() || 7;
      const within = (from?: string, to?: string) => (!from || from <= d) && (!to || to >= d);
      return !list("weekly-offs").some((w) => w.employee_id === e.id && w.day_of_week === iso && within(w.effective_from, w.effective_until))
        && !list("leaves").some((l) => l.employee_id === e.id && l.status === "APPROVED" && within(l.start_date, l.end_date));
    }).length;
    const mine = data.a.filter((x) => x.employee_id === e.id);
    const worked = new Set(mine.map((x) => x.work_date)).size;
    return { employee: e.full_name, code: e.employee_code, pod: pods[e.pod_id] ?? "No pod", assignments: mine.length,
      assigned_days: worked, available_days: available, utilisation_percent: available ? Math.round((100 * worked) / available) : 0 };
  }).sort((a, b) => b.utilisation_percent - a.utilisation_percent);
  const average = perf.length ? perf.reduce((s, p) => s + p.utilisation_percent, 0) / perf.length : 0;
  const flag = (v: number) => v > average + 20 ? "Above team average" : v < average - 20 ? "Below team average" : "Balanced";

  const chart = (title: string, rows: [string, number][]) => {
    const top = Math.max(1, ...rows.map((r) => r[1]));
    return <div className="card"><h2>{title}</h2>
      {rows.length ? rows.map(([k, v]) => <div key={k} className="bar"><span style={{ flex: "1 1 140px" }}>{k}</span><progress value={v} max={top} /><b>{v}</b></div>)
        : <p className="muted">No data yet.</p>}
    </div>;
  };
  const exports: [string, string, Row[]][] = [
    ["employees", "Employee data", list("employees/").map((e) => ({ code: e.employee_code, name: e.full_name, email: e.email, designation: e.designation, pod: pods[e.pod_id], active: e.is_active }))],
    ["allocations", "Allocation data", list("allocations").map((x) => ({ employee: people[x.employee_id], brand_process: work[x.brand_process_id], percent: x.allocation_percent, active: x.is_active }))],
    ["conflicts", "Conflict report", data.c.map((c) => ({ date: c.work_date, type: c.conflict_type, severity: c.severity, brand_process: work[c.brand_process_id], employee: people[c.employee_id], detail: c.message, resolved: c.resolved }))],
    ["performance", "Workload analytics", perf],
  ];

  return (
    <Shell title={moon} subtitle={moon === "Analytics" ? "Distribution of people, assignments and conflicts"
      : moon === "Performance" ? "Workload and utilisation per employee" : "Download data as CSV"}>
      <div className="card bar">
        <label>Roster<select value={id} onChange={(e) => setId(Number(e.target.value))}>
          {list("rosters").map((r) => <option key={r.id} value={r.id}>{r.year}-{String(r.month).padStart(2, "0")} v{r.version}</option>)}
        </select></label>
        {moon === "Performance" && <label>Search<input value={search} onChange={(e) => setSearch(e.target.value)} /></label>}
        <button onClick={() => { setMessage("Loading..."); setTick((t) => t + 1); }}>Refresh</button>
      </div>
      <p role="status">{message}</p>
      {moon === "Analytics" && <>
        <div className="grid">
          {[["Active employees", active.length], ["Assignments", data.a.length], ["Open conflicts", data.c.filter((c) => !c.resolved).length],
            ["Coverage", data.v?.percent == null ? "n/a" : `${data.v.percent}%`], ["Roster status", roster?.status?.replace(/_/g, " ") ?? "n/a"],
            ["Active brands", list("brands").length], ["Active processes", list("processes").length], ["Pods", list("pods").length],
            ["Active people with no allocation", active.filter((e) => !list("allocations").some((x) => x.is_active && x.employee_id === e.id)).length]].map(([k, v]) =>
            <div key={k} className="card stat"><span className="muted">{k}</span><b>{v}</b></div>)}
        </div>
        {chart("Active employees by pod", count(active, (e) => pods[e.pod_id] ?? "No pod"))}
        {chart("Assignments by brand / process", count(data.a, (x) => work[x.brand_process_id] ?? "Unknown"))}
        {chart("Assignments by pod", count(data.a, (x) => pods[list("employees/").find((e) => e.id === x.employee_id)?.pod_id] ?? "No pod"))}
        {chart("Understaffed slots by brand / process", count((data.v?.slots ?? []).filter((s: Row) => s.employee_ids.length < s.required), (s) => work[s.brand_process_id] ?? "Unknown"))}
        {chart("Conflicts by type", count(data.c, (c) => String(c.conflict_type).replace(/_/g, " ")))}
      </>}
      {moon === "Performance" && <>
        <p className="muted">Utilisation = assigned days out of days without a weekly off or approved leave. Team average: {Math.round(average)}%.</p>
        <div className="scroll"><table>
          <thead><tr><th>Employee</th><th>Pod</th><th>Assignments</th><th>Assigned days</th><th>Available days</th><th>Utilisation</th><th>Balance</th></tr></thead>
          <tbody>{perf.filter((p) => `${p.employee} ${p.code} ${p.pod}`.toLowerCase().includes(search.toLowerCase())).map((p) => <tr key={p.code}>
            <td>{p.employee}</td><td>{p.pod}</td><td>{p.assignments}</td><td>{p.assigned_days}</td><td>{p.available_days}</td>
            <td><progress value={p.utilisation_percent} max={100} /> {p.utilisation_percent}%</td><td>{flag(p.utilisation_percent)}</td>
          </tr>)}</tbody>
        </table></div>
      </>}
      {moon === "Export Station" && <div className="grid">
        <div className="card"><h2>Roster</h2>{id > 0 ? <a href={`${API}/rosters/${id}/export.csv`}>Export roster CSV</a> : "No roster yet."}</div>
        {exports.map(([file, title, rows]) => <div key={file} className="card"><h2>{title}</h2><p className="muted">{rows.length} rows</p>
          <button disabled={!rows.length || !!message} onClick={() => save(file, rows)}>Download CSV</button></div>)}
      </div>}
    </Shell>
  );
}