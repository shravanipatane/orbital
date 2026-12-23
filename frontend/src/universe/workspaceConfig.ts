
export interface MoonInfo {
  id: string;
  name: string;
  description: string;
}

export interface WorkspaceConfig {
  id: string;
  name: string;
  subtitle: string;
  accent: string;
  layout: string;
  description: string;
  moons: MoonInfo[];
}

export const workspaceConfig: Record<string, WorkspaceConfig> = {
  people: {
    id: "people",
    name: "People Galaxy",
    subtitle: "Your workforce universe",
    accent: "#B56BFF",
    layout: "people",
    description:
      "Manage employee profiles, availability, leave and comp-offs.",
    moons: [
      {
        id: "employees",
        name: "Employee Hub",
        description: "Employee profiles, roles and allocations.",
      },
      {
        id: "availability",
        name: "Availability",
        description: "Employee schedules and weekly offs.",
      },
      {
        id: "leave",
        name: "Leave Station",
        description: "Planned leave and approval management.",
      },
      {
        id: "comp-off",
        name: "Comp-Off Orbit",
        description: "Comp-off balances and utilisation.",
      },
    ],
  },

  teams: {
    id: "teams",
    name: "Team Nebula",
    subtitle: "Pods and team structure",
    accent: "#55C8FF",
    layout: "teams",
    description:
      "Organise employees into pods and manage team responsibilities.",
    moons: [
      {
        id: "pods",
        name: "Pod Network",
        description: "Create and manage operational pods.",
      },
      {
        id: "leads",
        name: "Lead Station",
        description: "Manage pod leads and responsibilities.",
      },
      {
        id: "workload",
        name: "Team Workload",
        description: "Review team workload distribution.",
      },
    ],
  },

  brands: {
    id: "brands",
    name: "Brand Constellation",
    subtitle: "Brands and processes",
    accent: "#FF7CB8",
    layout: "brands",
    description:
      "Configure brands, their processes and employee allocations.",
    moons: [
      {
        id: "registry",
        name: "Brand Registry",
        description: "Create and manage client brands.",
      },
      {
        id: "processes",
        name: "Process Lab",
        description: "Configure brand-specific processes.",
      },
      {
        id: "resources",
        name: "Resource Mapping",
        description: "Map employees to brand processes.",
      },
    ],
  },

  time: {
    id: "time",
    name: "Time Dimension",
    subtitle: "Calendars and operating rules",
    accent: "#7DE8D2",
    layout: "calendar",
    description:
      "Control operating days, holidays and weekly-off rules.",
    moons: [
      {
        id: "calendar",
        name: "Calendar Control",
        description: "Configure operating calendars.",
      },
      {
        id: "holidays",
        name: "Holiday Station",
        description: "Manage public holidays.",
      },
      {
        id: "rules",
        name: "Rule Engine",
        description: "Configure weekly offs and working rules.",
      },
    ],
  },

  roster: {
    id: "roster",
    name: "Roster Orbit",
    subtitle: "Monthly workforce scheduling",
    accent: "#FFD477",
    layout: "roster",
    description:
      "Generate, review and manage monthly workforce rosters.",
    moons: [
      {
        id: "planner",
        name: "Monthly Planner",
        description: "Generate a monthly roster.",
      },
      {
        id: "matrix",
        name: "Schedule Matrix",
        description: "Review employee schedules.",
      },
      {
        id: "versions",
        name: "Roster Versions",
        description: "Review saved roster versions.",
      },
    ],
  },

  conflicts: {
    id: "conflicts",
    name: "Conflict Radar",
    subtitle: "Coverage and constraint intelligence",
    accent: "#FF6F78",
    layout: "risk",
    description:
      "Identify coverage gaps, scheduling conflicts and unresolved constraints.",
    moons: [
      {
        id: "coverage",
        name: "Coverage Scanner",
        description: "Find staffing gaps.",
      },
      {
        id: "centre",
        name: "Conflict Centre",
        description: "Review scheduling conflicts.",
      },
      {
        id: "resolution",
        name: "Resolution Lab",
        description: "Explore possible resolutions.",
      },
    ],
  },

  ai: {
    id: "ai",
    name: "AI Intelligence",
    subtitle: "Operational intelligence",
    accent: "#A99AFF",
    layout: "intelligence",
    description:
      "Explore operational explanations and workforce recommendations.",
    moons: [
      {
        id: "chat",
        name: "ORBITAL Chat",
        description: "Ask questions about workforce operations.",
      },
      {
        id: "insights",
        name: "Insights",
        description: "Explore operational insights.",
      },
      {
        id: "recommendations",
        name: "Recommendations",
        description: "Review suggested improvements.",
      },
    ],
  },

  analytics: {
    id: "analytics",
    name: "Data Observatory",
    subtitle: "Workforce analytics",
    accent: "#65B7FF",
    layout: "analytics",
    description:
      "Understand workforce utilisation, coverage and performance.",
    moons: [
      {
        id: "reports",
        name: "Analytics",
        description: "Explore workforce analytics.",
      },
      {
        id: "performance",
        name: "Performance",
        description: "Review operational performance.",
      },
      {
        id: "exports",
        name: "Export Station",
        description: "Prepare reports and exports.",
      },
    ],
  },

  automation: {
    id: "automation",
    name: "Automation Station",
    subtitle: "Operational workflows",
    accent: "#FFAC76",
    layout: "automation",
    description:
      "Manage approval workflows, notifications and automation.",
    moons: [
      {
        id: "workflows",
        name: "Workflow Engine",
        description: "Configure operational workflows.",
      },
      {
        id: "notifications",
        name: "Notifications",
        description: "Manage operational notifications.",
      },
      {
        id: "approvals",
        name: "Approvals",
        description: "Review pending approvals.",
      },
    ],
  },
};
