
export interface PlanetInfo {
  id: string;
  name: string;
  subtitle: string;
  color: string;
  position: [number, number, number];
  size: number;
}

const orbitRadius = 8.5;

const departments = [
  {
    id: "people",
    name: "People Galaxy",
    subtitle: "Employees, availability and leave",
    color: "#A78BFA",
    size: 0.85,
  },
  {
    id: "teams",
    name: "Team Nebula",
    subtitle: "Pods, leads and team workload",
    color: "#38BDF8",
    size: 0.78,
  },
  {
    id: "brands",
    name: "Brand Constellation",
    subtitle: "Brands, processes and allocations",
    color: "#F472B6",
    size: 0.85,
  },
  {
    id: "time",
    name: "Time Dimension",
    subtitle: "Calendars, holidays and working rules",
    color: "#5EEAD4",
    size: 0.78,
  },
  {
    id: "roster",
    name: "Roster Orbit",
    subtitle: "Monthly roster planning and schedules",
    color: "#FBBF24",
    size: 0.9,
  },
  {
    id: "conflicts",
    name: "Conflict Radar",
    subtitle: "Coverage gaps and scheduling conflicts",
    color: "#F87171",
    size: 0.72,
  },
  {
    id: "ai",
    name: "AI Intelligence",
    subtitle: "AI assistant and recommendations",
    color: "#C084FC",
    size: 0.72,
  },
  {
    id: "analytics",
    name: "Data Observatory",
    subtitle: "Analytics, insights and reports",
    color: "#60A5FA",
    size: 0.68,
  },
  {
    id: "automation",
    name: "Automation Station",
    subtitle: "Approvals, workflows and notifications",
    color: "#FB923C",
    size: 0.68,
  },
];

export const planets: PlanetInfo[] = departments.map(
  (department, index) => {
    const angle = (index / departments.length) * Math.PI * 2;

    return {
      ...department,
      position: [
        Math.cos(angle) * orbitRadius,
        Math.sin(angle * 2) * 0.25,
        Math.sin(angle) * orbitRadius,
      ],
    };
  },
);
