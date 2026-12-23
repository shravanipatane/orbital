import { useEffect, useState } from "react";
import Shell from "./Shell";

const ROOT = `${import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"}/api`;
type Row = Record<string, any>;
let lastRoster = 0;

async function call(path: string, method = "GET", body?: object) {
  const res = await fetch(ROOT + path, { method, headers: { "Content-Type": "application/json", "X-API-Key": sessionStorage.getItem("mk") || "" }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json();
  if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Request failed");
  return data;
}
const text = (v: unknown) => String(v ?? "").replace(/_/g, " ");

export default function ConflictRadar({ moon }: { moon: string }) {
  const [rosters, setRosters] = useState<Row[]>([]);
  const [id, setId] = useState(lastRoster);
  const [look, setLook] = useState({ work: {} as Row, people: {} as Row, rules: [] as Row[] });
  const [data, setData] = useState({ a: [] as Row[], c: [] as Row[], b: [] as Row[] });
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [severity, setSeverity] = useState("");
  const [status, setStatus] = useState("PENDING");
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<Row | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    Promise.all(["/rosters", "/brands", "/processes", "/brand-processes", "/employees/", "/staffing-requirements"].map((p) => call(p)))
      .then(([r, b, p, bp, e, rules]) => {
        const map = (list: Row[]) => Object.fromEntries(list.map((x) => [x.id, x.full_name ?? x.name]));
        const brands = map(b), processes = map(p);
        setLook({ rules, people: map(e), work: Object.fromEntries(bp.map((x: Row) => [x.id, `${brands[x.brand_id]} / ${processes[x.process_id]}`])) });
        setRosters(r);
        setId((now) => now || r[0]?.id || 0);
        setBusy(false);
      }).catch((e) => { setMessage(e.message); setBusy(false); });
  }, []);

  useEffect(() => {
    lastRoster = id;
    setData({ a: [], c: [], b: [] });
    setOpen(null);
    if (!id) return;
    let live = true;
    setBusy(true);
    Promise.all([`assignments`, `conflicts`, `backup-recommendations?recommendation_status=${status}`].map((p) => call(`/rosters/${id}/${p}`)))
      .then(([a, c, b]) => { if (live) { setData({ a, c, b }); setBusy(false); } })
      .catch((e) => { if (live) { setMessage(e.message); setBusy(false); } });
    return () => { live = false; };
  }, [id, status, tick]);

  async function act(task: () => Promise<unknown>, done: string) {
    setBusy(true); setMessage("");
    try { await task(); setMessage(done); } catch (e) { setMessage((e as Error).message); }
    setBusy(false); setTick((t) => t + 1);
  }
  const decide = (rec: number, action: string) =>
    window.confirm(`${action === "approve" ? "Approve" : "Reject"} this backup?`) &&
    act(async () => {
      await call(`/rosters/${id}/backup-recommendations/${rec}/${action}`, "POST", {});
      if (action === "approve") await call(`/rosters/${id}/validate`, "POST");
    }, action === "approve" ? "Approved and revalidated." : "Rejected.");

  const coverage: Record<string, Row> = {};
  const slot = (date: string, work: number) => coverage[`${date}|${work}`] ??= { date, work, assigned: 0, gap: false };
  data.a.forEach((x) => { slot(x.work_date, x.brand_process_id).assigned += 1; });
  data.c.forEach((x) => { if (!x.resolved && x.brand_process_id && String(x.conflict_type).includes("COVERAGE")) slot(x.work_date, x.brand_process_id).gap = true; });
  const scanned = Object.values(coverage).map((s) => {
    const day = new Date(`${s.date}T00:00:00`).getDay() || 7;
    const rule = look.rules.find((r) => r.brand_process_id === s.work && r.day_of_week === day &&
      (!r.effective_from || r.effective_from <= s.date) && (!r.effective_until || r.effective_until >= s.date));
    const need: number | null = rule ? rule.minimum_staff : null;
    const pct = need ? Math.min(100, Math.round((100 * s.assigned) / need)) : null;
    return { ...s, need, pct, short: s.gap || (need !== null && s.assigned < need) } as Row;
  }).sort((x, y) => Number(y.short) - Number(x.short) || x.date.localeCompare(y.date));

  const source = moon === "Coverage Scanner" ? scanned : moon === "Conflict Centre"
    ? data.c.filter((c) => (!type || c.conflict_type === type) && (!severity || c.severity === severity))
    : data.b;
  const rows: Row[] = source.filter((r: Row) =>
    `${r.date ?? r.work_date} ${look.work[r.work ?? r.brand_process_id]} ${look.people[r.employee_id] ?? ""} ${r.message ?? ""}`.toLowerCase().includes(search.toLowerCase()));
  const pages = Math.max(1, Math.ceil(rows.length / 25));
  const current = Math.min(page, pages - 1);
  const shown = rows.slice(current * 25, current * 25 + 25);

  const choose = (label: string, value: string, set: (v: string) => void, values: string[]) =>
    <label>{label}<select value={value} onChange={(e) => { set(e.target.value); setPage(0); }}>
      <option value="">All</option>{values.map((v) => <option key={v} value={v}>{text(v)}</option>)}
    </select></label>;
  const stats = moon === "Coverage Scanner"
    ? [["Slots scanned", scanned.length], ["Short slots", scanned.filter((s) => s.short).length]]
    : moon === "Conflict Centre"
      ? [["Conflicts", data.c.length], ["Unresolved", data.c.filter((c) => !c.resolved).length]]
      : [["Suggestions shown", data.b.length]];
  const heads = moon === "Coverage Scanner" ? ["Date", "Brand / process", "Required (rule)", "Assigned", "Coverage"]
    : moon === "Conflict Centre" ? ["Date", "Type", "Brand / process", "Severity", "State", ""]
    : ["Date", "Employee", "From", "To", "Capacity", "Reason", "Decision"];

  return (
    <Shell title={moon} subtitle={moon === "Coverage Scanner" ? "Required versus assigned staff, short slots first"
      : moon === "Conflict Centre" ? "Every recorded conflict for the selected roster" : "Review backup suggestions before anything changes"}>
      <div className="card bar">
        <label>Roster<select value={id} disabled={busy} onChange={(e) => { setId(Number(e.target.value)); setPage(0); }}>
          <option value={0}>Choose roster</option>
          {rosters.map((r) => <option key={r.id} value={r.id}>{r.year}-{String(r.month).padStart(2, "0")} v{r.version}</option>)}
        </select></label>
        <label>Search<input value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} /></label>
        {moon === "Conflict Centre" && <>
          {choose("Type", type, setType, [...new Set(data.c.map((c) => String(c.conflict_type)))])}
          {choose("Severity", severity, setSeverity, [...new Set(data.c.map((c) => String(c.severity)))])}
          <button disabled={busy || !id} onClick={() => act(() => call(`/rosters/${id}/validate`, "POST"), "Validation finished.")}>Validate roster</button>
        </>}
        {moon === "Resolution Lab" && <>
          <label>Status<select value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }}>
            {["PENDING", "APPROVED", "REJECTED"].map((v) => <option key={v} value={v}>{v}</option>)}
          </select></label>
          <button className="primary" disabled={busy || !id} onClick={() => act(() => call(`/rosters/${id}/backup-recommendations`, "POST"), "Search finished.")}>Find backups</button>
        </>}
        <button disabled={busy || !id} onClick={() => { setMessage(""); setTick((t) => t + 1); }}>Refresh</button>
      </div>
      <p role="status">{busy ? "Loading..." : message}</p>
      <div className="grid">{stats.map(([k, v]) => <div key={k} className="card stat"><span className="muted">{k}</span><b>{v}</b></div>)}</div>
      {open && <div className="card">
        <b>{text(open.conflict_type)}</b><p>{open.message}</p>
        <p className="muted">{open.work_date} | {look.work[open.brand_process_id] ?? "No brand"} | {look.people[open.employee_id] ?? "No employee"}</p>
        <button onClick={() => setOpen(null)}>Close details</button>
      </div>}
      <div className="scroll"><table>
        <thead><tr>{heads.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{shown.map((r) => moon === "Coverage Scanner"
          ? <tr key={`${r.date}|${r.work}`}><td>{r.date}</td><td>{look.work[r.work]}</td><td>{r.need ?? "No rule"}</td><td>{r.assigned}</td>
              <td>{r.pct !== null && <progress value={r.pct} max={100} />} {r.pct !== null ? `${r.pct}%` : ""} {r.short ? "Short" : "OK"}</td></tr>
          : moon === "Conflict Centre"
            ? <tr key={r.id}><td>{r.work_date}</td><td>{text(r.conflict_type)}</td><td>{look.work[r.brand_process_id]}</td><td>{r.severity}</td>
                <td>{r.resolved ? "Resolved" : "Open"}</td><td><button onClick={() => setOpen(r)}>Details</button></td></tr>
            : <tr key={r.id}><td>{r.work_date}</td><td>{look.people[r.employee_id]}</td><td>{look.work[r.source_brand_process_id]}</td><td>{look.work[r.brand_process_id]}</td>
                <td>{r.allocation_percent}%</td><td>{r.reason}</td>
                <td>{r.status === "PENDING" ? <><button className="primary" disabled={busy} onClick={() => decide(r.id, "approve")}>Approve</button>{" "}
                  <button className="danger" disabled={busy} onClick={() => decide(r.id, "reject")}>Reject</button></> : r.status}</td></tr>)}</tbody>
      </table></div>
      {!busy && !rows.length && <p className="muted">Nothing to show for this selection.</p>}
      <div className="bar">
        <button disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</button>
        <span>Page {current + 1} of {pages}</span>
        <button disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</button>
      </div>
    </Shell>
  );
}