import Shell, { Nav } from "./Shell";
import { useContext, useEffect, useState } from "react";

const API = `${import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"}/api`;
// field:type  (n = number, d = date, b = true/false, t = text)
const TYPES: Record<string, string> = {
  employees: "employee_code full_name email designation pod_id:n is_active:b",
  pods: "name description",
  "pod-leads": "pod_id:n employee_id:n",
  brands: "name code description is_active:b",
  processes: "name code description is_active:b",
  "brand-processes": "brand_id:n process_id:n is_active:b",
  allocations: "employee_id:n brand_process_id:n allocation_percent:n valid_from:d valid_until:d is_active:b",
  "operating-rules": "brand_process_id:n calendar_type works_sundays:b works_public_holidays:b weekly_off_days effective_from:d effective_until:d",
  "staffing-requirements": "brand_process_id:n day_of_week:n minimum_staff:n effective_from:d effective_until:d",
  "weekly-offs": "employee_id:n day_of_week:n effective_from:d effective_until:d",
  "off-preferences": "employee_id:n day_of_week:n",
  holidays: "holiday_date:d name",
  leaves: "employee_id:n start_date:d end_date:d leave_type reason",
  "comp-offs": "employee_id:n earned_on:d expires_on:d notes",
};

export default function DataManager({ initial = "employees" }: { initial?: string }) {
  const [kind, setKind] = useState(initial);
  const nav = useContext(Nav);
  const [view, setView] = useState<any>(null);
  const [sort, setSort] = useState<{ n: string; up: boolean } | null>(null);
  const [tick, setTick] = useState(0);
  const [rows, setRows] = useState<any[]>([]);
  const [form, setForm] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState(0);
  const [message, setMessage] = useState("");
  const fields = TYPES[kind].split(" ").map((f) => f.split(":"));
  const listPath = (k: string) => (k === "employees" || k === "pods" ? `/${k}/` : `/${k}`);

  async function call(path: string, method = "GET", body?: object) {
    const res = await fetch(API + path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Check the values entered.");
    return data;
  }
  async function act(path: string, method: string, body?: object) {
    try {
      await call(path, method, body);
      setForm({}); setEditing(0); setAdding(false); setMessage("Saved successfully.");
      setRows(await call(listPath(kind)));
    } catch (e) { setMessage((e as Error).message); }
  }
  useEffect(() => {
    setForm({}); setEditing(0); setRows([]); setMessage("");
    call(listPath(kind)).then(setRows).catch((e) => setMessage(e.message));
  }, [kind, tick]);
  useEffect(() => { setView(null); setSort(null); }, [kind]);

  function save() {
    const body: Record<string, unknown> = {};
    for (const [name, type] of fields) {
      const v = form[name];
      if (v === undefined || (v === "" && !editing)) continue;
      body[name] = v === "" ? (name === "weekly_off_days" ? "" : null) : type === "n" ? Number(v) : type === "b" ? v === "true" : v;
    }
    act(editing ? `/admin/${kind}/${editing}` : listPath(kind), editing ? "PATCH" : "POST", body);
  }

  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const close = () => { setAdding(false); setEditing(0); setForm({}); setMessage(""); };
  useEffect(() => setAdding(false), [kind]);
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [kind, search, status]);
  const [refs, setRefs] = useState<Record<string, [number, string][]>>({});
  useEffect(() => {
    Promise.all(["/employees/", "/pods/", "/brands", "/processes", "/brand-processes"].map((p) => call(p)))
      .then(([e, p, b, pr, bp]) => {
        const pairs = (list: any[], key: string): [number, string][] => list.map((x) => [x.id, x[key]]);
        const name = (list: any[], id: number) => list.find((x) => x.id === id)?.name ?? id;
        setRefs({
          employee_id: pairs(e, "full_name"), pod_id: pairs(p, "name"), brand_id: pairs(b, "name"), process_id: pairs(pr, "name"),
          brand_process_id: bp.map((x: any) => [x.id, `${name(b, x.brand_id)} / ${name(pr, x.process_id)}`]),
          day_of_week: (kind === "staffing-requirements" ? [[0, "Every day"] as [number, string]] : []).concat(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((d, i) => [i + 1, d] as [number, string])),
        });
      }).catch((e) => setMessage(e.message));
  }, [kind]);
  const label = (n: string) => n.replace(/_id$/, "").replace(/_/g, " ");
  const show = (n: string, v: unknown) => typeof v === "boolean" ? (v ? "Yes" : "No") : String(refs[n]?.find(([id]) => id === v)?.[1] ?? v ?? "");
  const visible = rows.filter((r) =>
    (status === "all" || String(r.is_active) === status) &&
    fields.map(([n]) => show(n, r[n])).join(" ").toLowerCase().includes(search.toLowerCase()));
  if (sort) visible.sort((a, b) => show(sort.n, a[sort.n]).localeCompare(show(sort.n, b[sort.n]), undefined, { numeric: true }) * (sort.up ? 1 : -1));
  const pages = Math.max(1, Math.ceil(visible.length / 10));

  return (
    <Shell title="Manage data" subtitle="Add, edit and search your workforce records">
      {!nav && <div className="bar">
        <label>Records<select value={kind} onChange={(e) => setKind(e.target.value)}>
          {Object.keys(TYPES).map((k) => <option key={k} value={k}>{k.replace(/-/g, " ")}</option>)}
        </select></label>
      </div>}
      {(adding || editing > 0) && <div className="modal" role="dialog" aria-modal="true">
      <form className="card" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="grid">{fields.map(([name, type]) => {
          const set = (v: string) => setForm({ ...form, [name]: v });
          const options = type === "b" ? [["true", "Yes"], ["false", "No"]] : refs[name];
          return (
            <label key={name}>{label(name)}
              {options ? <select value={form[name] ?? ""} onChange={(e) => set(e.target.value)}>
                <option value="">Select</option>
                {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
              </select> : <input type={type === "d" ? "date" : type === "n" ? "number" : "text"} value={form[name] ?? ""} onChange={(e) => set(e.target.value)} />}
            </label>
          );
        })}</div>
        <div className="bar">
          <button type="submit" className="primary">{editing ? "Save changes" : "Add record"}</button>
          <button type="button" onClick={close}>Cancel</button>
        </div>
        <p role="alert">{message}</p>
      </form>
      </div>}
      <p role="status">{message}</p>
      <div className="bar">
        <button className="primary" onClick={() => { close(); setAdding(true); }}>Add new</button>
        <input aria-label="Search" placeholder="Search records" value={search} onChange={(e) => setSearch(e.target.value)} />
        {fields.some(([n]) => n === "is_active") && <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All</option><option value="true">Active</option><option value="false">Inactive</option>
        </select>}
        <span className="muted">{visible.length} of {rows.length}</span>
      </div>
      <div className="grid">
        {[["Total records", rows.length], ["Matching filters", visible.length], ...(fields.some(([f]) => f === "is_active")
          ? [["Active", rows.filter((r) => r.is_active).length], ["Inactive", rows.filter((r) => !r.is_active).length]] : [])].map(([k, v]) =>
          <div key={k} className="card stat"><span className="muted">{k}</span><b>{v}</b></div>)}
      </div>
      {view && <div className="card">
        {fields.map(([n]) => <p key={n}><span className="muted">{label(n)}: </span>{show(n, view[n])}</p>)}
        <button onClick={() => setView(null)}>Close</button>
      </div>}
      <div className="bar"><button onClick={() => setTick((t) => t + 1)}>Refresh</button></div>
      <h2>Records</h2>
      <div className="scroll"><table>
        <thead><tr>{fields.map(([n]) => <th key={n}><button onClick={() => setSort({ n, up: sort?.n === n ? !sort.up : true })}>{label(n)}{sort?.n === n ? (sort.up ? " (A-Z)" : " (Z-A)") : ""}</button></th>)}{(kind === "leaves" || kind === "comp-offs") && <th>status</th>}<th>Actions</th></tr></thead>
        <tbody>{visible.slice((Math.min(page, pages) - 1) * 10, Math.min(page, pages) * 10).map((r) => (
          <tr key={r.id}>
            {fields.map(([n]) => <td key={n} title={show(n, r[n])}>{n === "is_active" ? <span className={r[n] ? "badge ok" : "badge off"}>{r[n] ? "Active" : "Inactive"}</span> : show(n, r[n])}</td>)}
            {(kind === "leaves" || kind === "comp-offs") && <td>{r.status}{r.used_on ? ` (${r.used_on})` : ""}</td>}
            <td><button onClick={() => setView(r)}>View</button>{" "}{kind === "leaves" ? <>
              <button onClick={() => window.confirm("Approve this leave?") && act(`/leaves/${r.id}`, "PATCH", { status: "APPROVED" })}>Approve</button>{" "}
              <button className="danger" onClick={() => window.confirm("Reject this leave?") && act(`/leaves/${r.id}`, "PATCH", { status: "REJECTED" })}>Reject</button>
            </> : kind === "comp-offs" ? (r.status === "AVAILABLE" && <button onClick={() => {
              const used_on = window.prompt("Approve this comp-off for which date? (YYYY-MM-DD)");
              if (used_on) act(`/comp-offs/${r.id}/approve`, "POST", { used_on });
            }}>Approve</button>) : <>
              <button onClick={() => { setStatus("all"); setEditing(r.id); setForm(Object.fromEntries(fields.map(([n]) => [n, String(r[n] ?? "")]))); }}>Edit</button>{" "}
              {r.is_active === false
                ? <button onClick={() => window.confirm("Activate this record?") && act(`/admin/${kind}/${r.id}`, "PATCH", { is_active: true })}>Activate</button>
                : kind !== "operating-rules" && <button className="danger" onClick={() => window.confirm("Remove or deactivate this record?") && act(`/admin/${kind}/${r.id}`, "DELETE")}>{"is_active" in r ? "Deactivate" : "Remove"}</button>}
            </>}</td>
          </tr>
        ))}</tbody>
      </table></div>
      <div className="pager">
        <button disabled={page <= 1} onClick={() => setPage(Math.min(page, pages) - 1)}>Previous</button>
        <span>Page {Math.min(page, pages)} of {pages}</span>
        <button disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
      </div>
    </Shell>
  );
}