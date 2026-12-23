
import MoonNavigation from "../components/MoonNavigation";
import type { WorkspaceConfig } from "../universe/workspaceConfig";

interface PlanetWorkspaceProps {
  workspace: WorkspaceConfig;
  selectedMoonId: string | null;
  onSelectMoon: (moonId: string) => void;
  onReturn: () => void;
}

export default function PlanetWorkspace({
  workspace,
  selectedMoonId,
  onSelectMoon,
  onReturn,
}: PlanetWorkspaceProps) {
  const selectedMoon = workspace.moons.find(
    (moon) => moon.id === selectedMoonId
  );

  const layoutClass = `workspace-${workspace.layout}`;

  return (
    <section
      className={`planet-workspace ${layoutClass}`}
      style={{
        "--planet-accent": workspace.accent,
      } as React.CSSProperties}
    >
      <div className="workspace-heading">
        <div>
          <p className="workspace-eyebrow">
            ORBITAL / PLANETARY SYSTEM
          </p>

          <h2>{workspace.name}</h2>

          <p className="workspace-subtitle">
            {workspace.subtitle}
          </p>
        </div>

        <button
          className="universe-return"
          onClick={onReturn}
        >
          ← Universe
        </button>
      </div>

      <div className="workspace-intro">
        <div className="workspace-orb">
          <div className="workspace-orb-inner" />
        </div>

        <div>
          <p className="workspace-eyebrow">
            {workspace.name.toUpperCase()}
          </p>

          <h3>{workspace.description}</h3>

          <p className="workspace-muted">
            Select a moon to enter its operational workspace.
          </p>
        </div>
      </div>

      <div className="workspace-content">
        <div className="workspace-section-heading">
          <div>
            <p className="workspace-eyebrow">PLANETARY DESTINATIONS</p>
            <h3>Explore your moons</h3>
          </div>

          <span className="workspace-count">
            {workspace.moons.length} MODULES
          </span>
        </div>

        <MoonNavigation
          moons={workspace.moons}
          selectedMoonId={selectedMoonId}
          accent={workspace.accent}
          onSelect={onSelectMoon}
        />
      </div>

      {selectedMoon && (
        <div className="workspace-selection">
          <p className="workspace-eyebrow">
            ACTIVE DESTINATION
          </p>

          <h3>{selectedMoon.name}</h3>

          <p>{selectedMoon.description}</p>

          <span>Operational feature workspace — next build stage</span>
        </div>
      )}
    </section>
  );
}
