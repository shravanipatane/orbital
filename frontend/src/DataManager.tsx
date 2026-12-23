import { useEffect, useState } from "react";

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
  "operating-rules": "brand_process_id:n calendar_type works_sundays:b works_public_holidays:b weekly_off_days",
  "staffing-requirements": "brand_process_id:n day_of_week:n minimum_staff:n",
  "weekly-offs": "employee_id:n day_of_week:n",
  holidays: "holiday_date:d name",
  leaves: "employee_id:n start_date:d end_date:d leave_type reason",
  "comp-offs": "employee_id:n earned_on:d expires_on:d notes",
};

export default function DataManager({ initial = "employees" }: { initial?: string }) {
  const [kind, setKind] = useState(initial);
  const [rows, setRows] = useState<any[]>([]);
  const [form, setForm] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState(0);
  const [key, setKey] = useState(() => sessionStorage.getItem("mk") || "");
  const [message, setMessage] = useState("");
  const fields = TYPES[kind].split(" ").map((f) => f.split(":"));
  const listPath = (k: string) => (k === "employees" || k === "pods" ? `/${k}/` : `/${k}`);

  async function call(path: string, method = "GET", body?: object) {
    const res = await fetch(API + path, {
      method,
      headers: { "Content-Type": "application/json", "X-API-Key": key },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Check the values entered.");
    return data;
  }
  async function act(path: string, method: string, body?: object) {
    try {
      await call(path, method, body);
      setForm({}); setEditing(0); setMessage("Saved.");
      setRows(await call(listPath(kind)));
    } catch (e) { setMessage((e as Error).message); }
  }
  useEffect(() => {
    setForm({}); setEditing(0); setRows([]); setMessage("");
    call(listPath(kind)).then(setRows).catch((e) => setMessage(e.message));
  }, [kind]);

  function save() {
    const body: Record<string, unknown> = {};
    for (const [name, type] of fields) {
      const v = form[name];
      if (v === undefined || (v === "" && !editing)) continue;
      body[name] = v === "" ? null : type === "n" ? Number(v) : type === "b" ? v === "true" : v;
    }
    act(editing ? `/admin/${kind}/${editing}` : listPath(kind), editing ? "PATCH" : "POST", body);
  }

  return (
    <div style={{ position: "fixed", inset: 0, overflow: "auto", background: "#0b0a1f", color: "#e8e6ff", padding: 24, zIndex: 50 }}>
      <h2>Manage data</h2>
      <input type="password" placeholder="Manager key" value={key} onChange={(e) => { sessionStorage.setItem("mk", e.target.value); setKey(e.target.value); }} />{" "}
      <select value={kind} onChange={(e) => setKind(e.target.value)}>
        {Object.keys(TYPES).map((k) => <option key={k}>{k}</option>)}
      </select>
      <p>{fields.map(([name, type]) => (
        <label key={name} style={{ marginRight: 8 }}>{name}{" "}
          <input type={type === "d" ? "date" : type === "n" ? "number" : "text"} placeholder={type === "b" ? "true / false" : ""}
            value={form[name] ?? ""} onChange={(e) => setForm({ ...form, [name]: e.target.value })} />
        </label>
      ))}
        <button onClick={save}>{editing ? `Save #${editing}` : "Add"}</button>{" "}
        <button onClick={() => { setForm({}); setEditing(0); }}>Clear</button>
      </p>
      <p role="status">{message}</p>
      <table cellPadding={6}>
        <thead><tr><th>id</th>{fields.map(([n]) => <th key={n}>{n}</th>)}{kind === "leaves" && <th>status</th>}<th /></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id}>
            <td>{r.id}</td>
            {fields.map(([n]) => <td key={n}>{String(r[n] ?? "")}</td>)}
            {kind === "leaves" ? <td>{r.status}{" "}
              <button onClick={() => act(`/leaves/${r.id}`, "PATCH", { status: "APPROVED" })}>Approve</button>
              <button onClick={() => act(`/leaves/${r.id}`, "PATCH", { status: "REJECTED" })}>Reject</button></td>
              : kind !== "comp-offs" && <td>
                <button onClick={() => { setEditing(r.id); setForm(Object.fromEntries(fields.map(([n]) => [n, String(r[n] ?? "")]))); }}>Edit</button>
                <button onClick={() => window.confirm("Remove or deactivate this record?") && act(`/admin/${kind}/${r.id}`, "DELETE")}>Remove</button>
              </td>}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}