import { useEffect, useState } from "react";
import Shell from "./Shell";

const API = `${import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"}/api`;
const get = async (path: string): Promise<any[]> => {
  const res = await fetch(API + path);
  if (!res.ok) throw new Error("Could not load data.");
  return res.json();
};
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export default function SimpleDirectory({ moon }: { moon: string }) {
  const processes = moon === "Process Directory";
  const [rows, setRows] = useState<string[][]>([]);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("Loading...");
  useEffect(() => {
    const load = processes
      ? get("/processes").then((list) => list.map((p) => [String(p.name), String(p.description ?? "")]))
      : Promise.all([get("/weekly-offs"), get("/employees/")]).then(([offs, people]) => DAYS.map((day, i) => {
          const names = offs.filter((o) => o.day_of_week === i + 1)
            .map((o) => people.find((p) => p.id === o.employee_id)?.full_name ?? "Unknown");
          return [day, names.join(", ") || "Nobody"];
        }));
    load.then((r) => { setRows(r); setMessage(r.length ? "" : "No records yet."); }).catch((e) => setMessage(e.message));
  }, [processes]);
  return (
    <Shell title={moon} subtitle={processes ? "All processes (read only)" : "Who is off on each weekday, including dated rules (read only)"}>
      <div className="bar"><label>Search<input value={search} onChange={(e) => setSearch(e.target.value)} /></label></div>
      <p role="status">{message}</p>
      <div className="scroll"><table>
        <thead><tr>{(processes ? ["Process", "Description"] : ["Weekday", "Employees off"]).map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.filter((r) => r.join(" ").toLowerCase().includes(search.toLowerCase())).map((r, i) =>
          <tr key={i}><td>{r[0]}</td><td title={r[1]}>{r[1]}</td></tr>)}</tbody>
      </table></div>
    </Shell>
  );
}
