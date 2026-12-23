import { useEffect, useState } from "react";
import Shell from "./Shell";

const API = `${import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"}/api`;
type Row = Record<string, any>;
const call = async (path: string, method = "GET", body?: object): Promise<any> => {
  const res = await fetch(API + path, { method, headers: { "Content-Type": "application/json", "X-API-Key": sessionStorage.getItem("mk") || "" }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json();
  if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Request failed");
  return data;
};
const stored = (): string[] => { try { return JSON.parse(localStorage.getItem("orbital-read") ?? "[]"); } catch { return []; } };

export default function Automation({ moon }: { moon: string }) {
  const [base, setBase] = useState<Record<string, Row[]>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(true);
  const [tick, setTick] = useState(0);
  const [month, setMonth] = useState("");
  const [read, setRead] = useState<string[]>(stored);

  useEffect(() => {
    (async () => {
      const keys = ["rosters", "employees/", "pods", "leaves", "brands", "processes", "brand-processes"];
      const list = await Promise.all(keys.map((k) => call(`/${k}`)));
      const id = list[0][0]?.id;
      const [a, c, b] = id ? await Promise.all(["assignments", "conflicts", "backup-recommendations?recommendation_status=PENDING"]
        .map((p) => call(`/rosters/${id}/${p}`))) : [[], [], []];
      setBase({ ...Object.fromEntries(keys.map((k, i) => [k, list[i]])), a, c, b });
      setBusy(false);
    })().catch((e) => { setMessage(e.message); setBusy(false); });
  }, [tick]);

  const rows = (k: string) => base[k] ?? [];
  const names = (k: string) => Object.fromEntries(rows(k).map((x) => [x.id, x.name ?? x.full_name]));
  const people = names("employees/"), brands = names("brands"), processes = names("processes");
  const work = Object.fromEntries(rows("brand-processes").map((x) => [x.id, `${brands[x.brand_id]} / ${processes[x.process_id]}`]));
  const roster = rows("rosters")[0];
  const label = roster ? `${roster.year}-${String(roster.month).padStart(2, "0")} v${roster.version}` : "none";

  async function run(question: string, task: () => Promise<unknown>) {
    if (!window.confirm(question)) return;
    setBusy(true); setMessage("");
    try { await task(); setMessage("Done."); } catch (e) { setMessage((e as Error).message); }
    setTick((t) => t + 1);
  }
  const table = (heads: string[], body: React.ReactNode) =>
    <div className="scroll"><table><thead><tr>{heads.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{body}</tbody></table></div>;

  const leaves = rows("leaves").filter((l) => l.status === "PENDING");
  const notes = [
    ...leaves.map((l) => ({ key: `l${l.id}`, type: "Leave request", text: `${people[l.employee_id]}: ${l.start_date} to ${l.end_date}` })),
    ...rows("b").map((b) => ({ key: `b${b.id}`, type: "Backup suggestion", text: `${people[b.employee_id]} for ${work[b.brand_process_id]} on ${b.work_date}` })),
    ...rows("c").filter((c) => !c.resolved).map((c) => ({ key: `c${c.id}`, type: "Conflict", text: `${c.work_date}: ${c.message}` })),
  ];
  const mark = (keys: string[]) => {
    setRead(keys);
    try { localStorage.setItem("orbital-read", JSON.stringify(keys)); } catch { /* storage unavailable */ }
  };

  return (
    <Shell title={moon} subtitle={`Live records. Latest roster: ${label}`}>
      <p role="status">{busy ? "Loading..." : message}</p>
      <div className="bar"><button disabled={busy} onClick={() => { setBusy(true); setMessage(""); setTick((t) => t + 1); }}>Refresh</button></div>

      {moon === "Workflow Engine" && <>
        <div className="grid">
          <div className="card"><h2>Generate roster</h2><p className="muted">Manual trigger. Creates a new version.</p>
            <label>Month<input type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></label>
            <button className="primary" disabled={busy || !month} onClick={() => run(`Generate a roster for ${month}?`, () => {
              const [year, m] = month.split("-").map(Number);
              return call("/rosters/generate", "POST", { year, month: m });
            })}>Run</button></div>
          <div className="card"><h2>Validate roster</h2><p className="muted">Manual trigger. Rechecks {label}.</p>
            <button disabled={busy || !roster} onClick={() => run(`Validate ${label}?`, () => call(`/rosters/${roster.id}/validate`, "POST"))}>Run</button></div>
          <div className="card"><h2>Find backups</h2><p className="muted">Manual trigger. Suggests cover for {label}.</p>
            <button disabled={busy || !roster} onClick={() => run(`Find backups for ${label}?`, () => call(`/rosters/${roster.id}/backup-recommendations`, "POST"))}>Run</button></div>
        </div>
        <h2>Generation history</h2>
        {table(["Roster", "Status", "Generated"], rows("rosters").map((r) =>
          <tr key={r.id}><td>{r.year}-{r.month} v{r.version}</td><td>{String(r.status).replace(/_/g, " ")}</td><td>{String(r.generated_at ?? r.created_at).slice(0, 10)}</td></tr>))}
      </>}

      {moon === "Notifications" && <>
        <div className="bar"><span>{notes.filter((n) => !read.includes(n.key)).length} unread</span>
          <button onClick={() => mark(notes.map((n) => n.key))}>Mark all read</button></div>
        {table(["State", "Type", "Detail"], notes.map((n) =>
          <tr key={n.key}><td>{read.includes(n.key) ? "Read" : <button onClick={() => mark([...read, n.key])}>Mark read</button>}</td><td>{n.type}</td><td title={n.text}>{n.text}</td></tr>))}
      </>}

      {moon === "Approvals" && table(["Type", "Requester / employee", "Date", "Details", "Status", "Decision"], [
        ...leaves.map((l) => <tr key={`l${l.id}`}><td>Leave</td><td>{people[l.employee_id]}</td><td>{l.start_date} to {l.end_date}</td><td>{l.leave_type}: {l.reason ?? "No reason given"}</td><td>{l.status}</td>
          <td>{["APPROVED", "REJECTED"].map((s) => <button key={s} disabled={busy} onClick={() => run(`Mark this leave ${s}?`, () => call(`/leaves/${l.id}`, "PATCH", { status: s }))}>{s === "APPROVED" ? "Approve" : "Reject"}</button>)}</td></tr>),
        ...rows("b").map((b) => <tr key={`b${b.id}`}><td>Backup</td><td>{people[b.employee_id]}</td><td>{b.work_date}</td><td title={b.reason}>{work[b.brand_process_id]}: {b.reason}</td><td>{b.status}</td>
          <td>{["approve", "reject"].map((s) => <button key={s} disabled={busy} onClick={() => run(`${s} this backup?`, async () => {
            await call(`/rosters/${roster.id}/backup-recommendations/${b.id}/${s}`, "POST", {});
            if (s === "approve") await call(`/rosters/${roster.id}/validate`, "POST");
          })}>{s === "approve" ? "Approve" : "Reject"}</button>)}</td></tr>),
      ])}

      {moon === "Workload Distribution" && <div className="grid">
        {rows("pods").map((p) => {
          const members = rows("employees/").filter((e) => e.pod_id === p.id && e.is_active)
            .map((e) => ({ name: e.full_name, n: rows("a").filter((x) => x.employee_id === e.id).length }));
          const sum = members.reduce((s, m) => s + m.n, 0);
          const top = Math.max(1, ...members.map((m) => m.n));
          return <div key={p.id} className="card"><h2>{p.name}</h2>
            <p className="muted">{members.length} people | {sum} assignments | {members.length ? (sum / members.length).toFixed(1) : 0} each</p>
            {members.map((m) => <div key={m.name} className="bar"><span style={{ flex: "1 1 100px" }}>{m.name}</span><progress value={m.n} max={top} /><b>{m.n}</b></div>)}
          </div>;
        })}
      </div>}
    </Shell>
  );
}