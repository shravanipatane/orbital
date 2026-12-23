import { useState } from "react";

const API = `${import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"}/api/rosters`;
type Row = Record<string, any>;

export default function Operations() {
  const [key, setKey] = useState(() => sessionStorage.getItem("mk") || "");
  const [rosters, setRosters] = useState<Row[]>([]);
  const [id, setId] = useState(0);
  const [conflicts, setConflicts] = useState<Row[]>([]);
  const [backups, setBackups] = useState<Row[]>([]);
  const [month, setMonth] = useState("2027-02");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function call(path: string, method = "GET", body?: object) {
    const res = await fetch(API + path, {
      method,
      headers: { "Content-Type": "application/json", "X-API-Key": key },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Request failed");
    return data;
  }
  async function run(task: () => Promise<void>) {
    setBusy(true); setMessage("");
    try { await task(); } catch (e) { setMessage((e as Error).message); }
    setBusy(false);
  }
  async function load(next = id) {
    setRosters(await call(""));
    if (!next) return;
    setId(next);
    setConflicts(await call(`/${next}/conflicts`));
    setBackups(await call(`/${next}/backup-recommendations?recommendation_status=PENDING`));
  }
  const decide = (rec: number, action: string) =>
    run(async () => { await call(`/${id}/backup-recommendations/${rec}/${action}`, "POST", {}); await load(); });

  return (
    <div style={{ position: "fixed", inset: 0, overflow: "auto", background: "#0b0a1f", color: "#e8e6ff", padding: 24, zIndex: 50 }}>
      <h2>Roster Operations</h2>
      <input type="password" placeholder="Manager key" value={key} onChange={(e) => { sessionStorage.setItem("mk", e.target.value); setKey(e.target.value); }} />{" "}
      <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />{" "}
      <button disabled={busy} onClick={() => run(async () => {
        const [year, m] = month.split("-").map(Number);
        const r = await call("/generate", "POST", { year, month: m });
        await load(r.id);
      })}>Generate</button>{" "}
      <button disabled={busy} onClick={() => run(() => load())}>Refresh</button>{" "}
      <select value={id} onChange={(e) => run(() => load(Number(e.target.value)))}>
        <option value={0}>Choose roster</option>
        {rosters.map((r) => <option key={r.id} value={r.id}>{r.year}-{r.month} v{r.version} {r.status}</option>)}
      </select>
      <p role="status">{busy ? "Working..." : message}</p>
      {id > 0 && <>
        <a style={{ color: "#67e8f9" }} href={`${API}/${id}/export.csv`}>Download CSV</a>
        <h3>Conflicts ({conflicts.length})</h3>
        <ul>{conflicts.map((c) => <li key={c.id}>{c.work_date}: {c.message}</li>)}</ul>
        <h3>Pending backups ({backups.length})</h3>
        <button disabled={busy} onClick={() => run(async () => { await call(`/${id}/backup-recommendations`, "POST"); await load(); })}>Find backups</button>
        <ul>{backups.map((b) => <li key={b.id}>
          {b.work_date}: employee {b.employee_id} for brand-process {b.brand_process_id} at {b.allocation_percent}%{" "}
          <button disabled={busy} onClick={() => decide(b.id, "approve")}>Approve</button>{" "}
          <button disabled={busy} onClick={() => decide(b.id, "reject")}>Reject</button>
        </li>)}</ul>
      </>}
    </div>
  );
}