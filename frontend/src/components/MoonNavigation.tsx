
import type { MoonInfo } from "../universe/workspaceConfig";

interface MoonNavigationProps {
  moons: MoonInfo[];
  selectedMoonId: string | null;
  accent: string;
  onSelect: (moonId: string) => void;
}

export default function MoonNavigation({
  moons,
  selectedMoonId,
  accent,
  onSelect,
}: MoonNavigationProps) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {moons.map((moon) => {
        const active = selectedMoonId === moon.id;

        return (
          <button
            key={moon.id}
            onClick={() => onSelect(moon.id)}
            aria-pressed={active}
            className="moon-card rounded-xl border p-4 text-left transition duration-300"
            style={{
              borderColor: active
                ? accent
                : "rgba(255,255,255,0.10)",
              background: active
                ? `${accent}18`
                : "rgba(255,255,255,0.035)",
              boxShadow: active
                ? `0 0 22px ${accent}25`
                : "none",
            }}
          >
            <div className="flex items-center gap-3">
              <span
                className="h-3 w-3 shrink-0 rounded-full"
                style={{
                  background: accent,
                  boxShadow: `0 0 12px ${accent}`,
                }}
              />

              <span className="text-sm font-semibold text-white">
                {moon.name}
              </span>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-gray-400">
              {moon.description}
            </p>

            <p
              className="mt-3 text-[10px] tracking-widest"
              style={{ color: accent }}
            >
              {active ? "SELECTED" : "EXPLORE →"}
            </p>
          </button>
        );
      })}
    </div>
  );
}
