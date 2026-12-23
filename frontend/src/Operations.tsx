import { useEffect, useState } from "react";
import Shell from "./Shell";

const ROOT = `${import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"}/api`;
type Row = Record<string, any>;

async function call(path: string, method = "GET", body?: object) {
  const res = await fetch(ROOT + path, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json();
  if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Request failed");
  return data;
}

export default function Operations() {
  const [rosters, setRosters] = useState<Row[]>([]);
  const [id, setId] = useState(0);
  const [detail, setDetail] = useState({ assigned: 0, conflicts: [] as Row[], backups: [] as Row[], percent: null as number | null });
  const [names, setNames] = useState({ people: {} as Row, work: {} as Row });
  const [month, setMonth] = useState("2027-02");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function load(next: number) {
    setId(next);
    setDetail({ assigned: 0, conflicts: [], backups: [], percent: null });
    setRosters(await call("/rosters"));
    if (!next) return;
    const [a, conflicts, backups, cover] = await Promise.all([
      call(`/rosters/${next}/assignments`), call(`/rosters/${next}/conflicts`),
      call(`/rosters/${next}/backup-recommendations?recommendation_status=PENDING`),
      call(`/rosters/${next}/coverage`),
    ]);
    setDetail({ assigned: a.length, conflicts, backups, percent: cover.percent });
  }
  async function run(task: () => Promise<unknown>) {
    setBusy(true); setMessage("");
    try { await task(); } catch (e) { setMessage((e as Error).message); }
    setBusy(false);
  }
  useEffect(() => {
    run(async () => {
      const [e, b, p, bp] = await Promise.all([call("/employees/"), call("/brands"), call("/processes"), call("/brand-processes")]);
      const map = (list: Row[]) => Object.fromEntries(list.map((x) => [x.id, x.full_name ?? x.name]));
      const brands = map(b), processes = map(p);
      setNames({ people: map(e), work: Object.fromEntries(bp.map((x: Row) => [x.id, `${brands[x.brand_id]} / ${processes[x.process_id]}`])) });
      const list = await call("/rosters");
      await load(list[0]?.id ?? 0);
    });
  }, []);

  const roster = rosters.find((r) => r.id === id);
  const coverage = detail.percent === null ? "n/a" : `${detail.percent}%`;
  const decide = (rec: number, action: string) =>
    window.confirm(`${action === "approve" ? "Approve" : "Reject"} this backup?`) &&
    run(async () => { await call(`/rosters/${id}/backup-recommendations/${rec}/${action}`, "POST", {}); await load(id); });

  return (
    <Shell title="Roster operations" subtitle="Generate, check and resolve monthly rosters">
      <div className="card bar">
        <label>Month<input type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></label>
        <button className="primary" disabled={busy || !month} onClick={() => run(async () => {
          const [year, m] = month.split("-").map(Number);
          const exists = rosters.some((r) => r.year === year && r.month === m);
          if (exists && !window.confirm("A roster exists for this month. Create a new version? Older versions are kept; manual edits are not copied.")) return;
          await load((await call("/rosters/generate", "POST", { year, month: m, replace_existing: exists })).id);
        })}>Generate roster</button>
        <label>Version<select value={id} disabled={busy} onChange={(e) => run(() => load(Number(e.target.value)))}>
          <option value={0}>Choose roster</option>
          {rosters.map((r) => <option key={r.id} value={r.id}>{r.year}-{String(r.month).padStart(2, "0")} v{r.version}</option>)}
        </select></label>
        {id > 0 && <>
          <button disabled={busy} onClick={() => run(async () => { await call(`/rosters/${id}/validate`, "POST"); await load(id); })}>Validate</button>
          <button disabled={busy || roster?.status === "PUBLISHED"} onClick={() => window.confirm("Publish this roster?") && run(async () => { await call(`/rosters/${id}/publish`, "POST"); await load(id); })}>Publish</button>
          <a href={`${ROOT}/rosters/${id}/export.csv`}>Export CSV</a>
        </>}
      </div>
      <p role="status">{busy ? "Working..." : message}</p>
      <div className="grid">
        {[["Assignments", detail.assigned], ["Coverage", coverage], ["Conflicts", detail.conflicts.length], ["Status", roster?.status?.replace(/_/g, " ") ?? "n/a"]].map(([k, v]) =>
          <div key={k} className="card stat"><span className="muted">{k}</span><b style={k === "Status" ? { fontSize: 15 } : undefined}>{v}</b></div>)}
      </div>
      <h2>Conflicts</h2>
      <div className="scroll"><table>
        <thead><tr><th>Date</th><th>Type</th><th>Brand / process</th><th>Detail</th></tr></thead>
        <tbody>{detail.conflicts.map((c) => <tr key={c.id}>
          <td>{c.work_date}</td><td>{String(c.conflict_type).replace(/_/g, " ")}</td><td>{names.work[c.brand_process_id]}</td><td title={c.message}>{c.message}</td>
        </tr>)}</tbody>
      </table></div>
      <h2>Backup recommendations ({detail.backups.length})</h2>
      <div className="bar"><button disabled={busy || !id} onClick={() => run(async () => { await call(`/rosters/${id}/backup-recommendations`, "POST"); await load(id); })}>Find backups</button></div>
      <div className="scroll"><table>
        <thead><tr><th>Date</th><th>Employee</th><th>Brand / process</th><th>Capacity</th><th>Actions</th></tr></thead>
        <tbody>{detail.backups.map((b) => <tr key={b.id}>
          <td>{b.work_date}</td><td>{names.people[b.employee_id]}</td><td>{names.work[b.brand_process_id]}</td><td>{b.allocation_percent}%</td>
          <td><button className="primary" disabled={busy} onClick={() => decide(b.id, "approve")}>Approve</button>{" "}
            <button className="danger" disabled={busy} onClick={() => decide(b.id, "reject")}>Reject</button></td>
        </tr>)}</tbody>
      </table></div>
    </Shell>
  );
}