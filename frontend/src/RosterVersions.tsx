import { useEffect, useState } from "react";
import Shell from "./Shell";

const API = `${import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"}/api`;
type Row = Record<string, any>;
const call = async (path: string, method = "GET"): Promise<any> => {
  const res = await fetch(API + path, { method, headers: { "X-API-Key": sessionStorage.getItem("mk") || "" } });
  if (!res.ok) throw new Error(`Request failed: ${path}`);
  return res.json();
};

export default function RosterVersions() {
  const [rows, setRows] = useState<Row[]>([]);
  const [status, setStatus] = useState("");
  const [message, setMessage] = useState("Loading...");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    (async () => {
      const rosters: Row[] = await call("/rosters");
      setRows(await Promise.all(rosters.map(async (r) => {
        const [a, c] = await Promise.all([call(`/rosters/${r.id}/assignments`), call(`/rosters/${r.id}/conflicts`)]);
        return { ...r, assignments: a.length, open: c.filter((x: Row) => !x.resolved).length };
      })));
      setMessage(rosters.length ? "" : "No rosters yet. Generate one in Monthly Planner.");
    })().catch((e) => setMessage(e.message));
  }, [tick]);
  const validate = async (r: Row) => {
    if (!window.confirm(`Validate ${r.year}-${r.month} v${r.version}?`)) return;
    setMessage("Validating...");
    try { await call(`/rosters/${r.id}/validate`, "POST"); setTick((t) => t + 1); }
    catch (e) { setMessage((e as Error).message); }
  };
  const text = (v: unknown) => String(v).replace(/_/g, " ");
  return (
    <Shell title="Roster Versions" subtitle="History of every generated roster">
      <div className="bar">
        <label>Status<select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option>{[...new Set(rows.map((r) => String(r.status)))].map((s) => <option key={s} value={s}>{text(s)}</option>)}
        </select></label>
        <button onClick={() => { setMessage("Loading..."); setTick((t) => t + 1); }}>Refresh</button>
      </div>
      <p role="status">{message}</p>
      <div className="scroll"><table>
        <thead><tr>{["Month", "Version", "Status", "Created", "Assignments", "Open conflicts", "Actions"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.filter((r) => !status || r.status === status).map((r) => <tr key={r.id}>
          <td>{r.year}-{String(r.month).padStart(2, "0")}</td><td>v{r.version}</td><td>{text(r.status)}</td><td>{String(r.created_at).slice(0, 10)}</td>
          <td>{r.assignments}</td><td>{r.open}</td>
          <td><button onClick={() => validate(r)}>Validate</button> <a href={`${API}/rosters/${r.id}/export.csv`}>Export CSV</a></td>
        </tr>)}</tbody>
      </table></div>
    </Shell>
  );
}