import { useEffect, useState } from "react";

const API = `${import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"}/api`;
const get = async (path: string) => {
  const res = await fetch(API + path);
  if (!res.ok) throw new Error("Could not load data.");
  return res.json();
};

export default function Reports() {
  const [rosters, setRosters] = useState<any[]>([]);
  const [id, setId] = useState(0);
  const [data, setData] = useState<{ a: any[]; c: any[]; e: any[] }>({ a: [], c: [], e: [] });
  const [message, setMessage] = useState("Loading...");
  useEffect(() => {
    get("/rosters").then((r) => { setRosters(r); setId(r[0]?.id ?? 0); setMessage(r.length ? "" : "No rosters yet."); })
      .catch((e) => setMessage(e.message));
  }, []);
  useEffect(() => {
    if (!id) return;
    let current = true;
    setData({ a: [], c: [], e: [] });
    Promise.all([get(`/rosters/${id}/assignments`), get(`/rosters/${id}/conflicts`), get("/employees/")])
      .then(([a, c, e]) => { if (current) setData({ a, c, e }); })
      .catch((e) => setMessage(e.message));
    return () => { current = false; };
  }, [id]);

  const days = [...new Set(data.a.map((x) => x.work_date as string))].sort();
  const pods: Record<string, number> = {};
  data.a.forEach((x) => {
    const pod = data.e.find((e) => e.id === x.employee_id)?.pod_id ?? "none";
    pods[pod] = (pods[pod] ?? 0) + 1;
  });

  return (
    <div style={{ position: "fixed", inset: 0, overflow: "auto", background: "#0b0a1f", color: "#e8e6ff", padding: 24, zIndex: 50 }}>
      <h2>Schedule and workload</h2>
      <select value={id} onChange={(e) => setId(Number(e.target.value))}>
        {rosters.map((r) => <option key={r.id} value={r.id}>{r.year}-{r.month} v{r.version} {r.status}</option>)}
      </select>
      <p role="status">{message}</p>
      <p>Assignments: {data.a.length} | Conflicts: {data.c.length} | People scheduled: {new Set(data.a.map((x) => x.employee_id)).size} of {data.e.length}</p>
      {id > 0 && <a style={{ color: "#67e8f9" }} href={`${API}/rosters/${id}/export.csv`}>Download CSV</a>}
      <h3>Pod workload (assignments)</h3>
      <ul>{Object.entries(pods).map(([pod, n]) => <li key={pod}>Pod {pod}: {n}</li>)}</ul>
      <h3>Schedule matrix (brand-process IDs)</h3>
      <table cellPadding={4} border={1} style={{ borderCollapse: "collapse" }}>
        <thead><tr><th>Employee</th><th>Total</th>{days.map((d) => <th key={d}>{d.slice(8)}</th>)}</tr></thead>
        <tbody>{data.e.map((e) => {
          const mine = data.a.filter((x) => x.employee_id === e.id);
          return (
            <tr key={e.id}>
              <td>{e.full_name}</td><td>{mine.length}</td>
              {days.map((d) => <td key={d}>{mine.filter((x) => x.work_date === d).map((x) => x.brand_process_id).join(",")}</td>)}
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}