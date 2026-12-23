import { createPortal } from "react-dom";
import DataManager from "./DataManager";
import Operations from "./Operations";
import Reports from "./Reports";

const DATA: Record<string, string> = {
  "Employee Hub": "employees", "Availability": "weekly-offs", "Leave Station": "leaves", "Comp-Off Orbit": "comp-offs",
  "Pod Network": "pods", "Lead Station": "pod-leads", "Brand Registry": "brands", "Process Lab": "brand-processes",
  "Resource Mapping": "allocations", "Calendar Control": "operating-rules", "Holiday Station": "holidays",
  "Rule Engine": "staffing-requirements", "Approvals": "leaves",
};
const OPERATIONS = ["Monthly Planner", "Roster Versions", "Coverage Scanner", "Conflict Centre", "Resolution Lab"];
const REPORTS = ["Schedule Matrix", "Team Workload", "Analytics", "Performance", "Export Station"];

export default function MoonPanel({ moonId, onClose }: { moonId: string; onClose: () => void }) {
  return createPortal(
    <>
      {DATA[moonId] ? <DataManager key={moonId} initial={DATA[moonId]} />
        : OPERATIONS.includes(moonId) ? <Operations />
        : REPORTS.includes(moonId) ? <Reports />
        : <div style={{ position: "fixed", inset: 0, background: "#0b0a1f", color: "#e8e6ff", padding: 24, zIndex: 50 }}>This module is not built yet.</div>}
      <button onClick={onClose} style={{ position: "fixed", top: 16, right: 16, zIndex: 65, padding: "8px 14px" }}>Back to planet</button>
    </>,
    document.body,
  );
}