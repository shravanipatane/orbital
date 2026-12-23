import RosterVersions from "./RosterVersions";
import Automation from "./Automation";
import Intelligence from "./Intelligence";
import Observatory from "./Observatory";
import ScheduleMatrix from "./ScheduleMatrix";
import ConflictRadar from "./ConflictRadar";
import Shell, { Nav } from "./Shell";
import SimpleDirectory from "./SimpleDirectory";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import DataManager from "./DataManager";
import Operations from "./Operations";
import Reports from "./Reports";

const DATA: Record<string, string> = {
  "Employee Directory": "employees", "Availability & Weekly Offs": "weekly-offs", "Leave Management": "leaves", "Comp-Off Management": "comp-offs",
  "Pod Directory": "pods", "Pod Leads": "pod-leads", "Brand Directory": "brands", "Brand-Process Mapping": "brand-processes",
  "Resource Allocations": "allocations", "Process Directory": "processes", "Operating Calendars": "operating-rules", "Holiday Calendar": "holidays",
  "Staffing Requirements": "staffing-requirements", "Approvals": "leaves",
};
const OPERATIONS = ["Monthly Planner", "Roster Versions", "Coverage Scanner", "Conflict Centre", "Resolution Lab"];
const REPORTS = ["Schedule Matrix", "Workload Distribution", "Analytics", "Performance", "Export Station"];

export default function MoonPanel({ moonId, onClose, planet, moons, onSelect }: { moonId: string; onClose: () => void; planet: string; moons: string[]; onSelect: (m: string) => void }) {
  useEffect(() => {
    window.addEventListener("ws-close", onClose);
    return () => window.removeEventListener("ws-close", onClose);
  }, [onClose]);
  return createPortal(
    <Nav.Provider value={{ planet, moons, moon: moonId, select: onSelect }}>
      {moonId === "Roster Versions" ? <RosterVersions />
        : ["Workflow Engine", "Notifications", "Approvals", "Workload Distribution"].includes(moonId) ? <Automation key={moonId} moon={moonId} />
        : ["ORBITAL Chat", "Insights", "Recommendations"].includes(moonId) ? <Intelligence key={moonId} moon={moonId} />
        : ["Weekly-Off Rules"].includes(moonId) ? <SimpleDirectory key={moonId} moon={moonId} />
        : DATA[moonId] ? <DataManager key={moonId} initial={DATA[moonId]} />
        : ["Coverage Scanner", "Conflict Centre", "Resolution Lab"].includes(moonId) ? <ConflictRadar key={moonId} moon={moonId} />
        : OPERATIONS.includes(moonId) ? <Operations />
        : moonId === "Schedule Matrix" ? <ScheduleMatrix />
        : ["Analytics", "Performance", "Export Station"].includes(moonId) ? <Observatory key={moonId} moon={moonId} />
        : REPORTS.includes(moonId) ? <Reports />
        : <Shell title={moonId} subtitle="Incomplete feature"><p className="card">This module is not built yet.</p></Shell>}
    </Nav.Provider>,
    document.body,
  );
}