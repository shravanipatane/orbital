import { createContext, useContext, useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import "./workspace.css";

export const Nav = createContext<{ planet: string; moons: string[]; moon: string; select: (m: string) => void } | null>(null);
let openCount = 0;

export default function Shell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const nav = useContext(Nav);
  useEffect(() => {
    openCount += 1;
    document.body.classList.add("ws-open");
    return () => { if (--openCount === 0) document.body.classList.remove("ws-open"); };
  }, []);
  return createPortal(
    <div className="ws" data-planet={nav?.planet}>
      <div className="topbar">
        <span className="brand"><img src="/orbital-logo.png" alt="" />ORBITAL</span>
        <span className="muted"><button onClick={() => window.dispatchEvent(new Event(nav ? "ws-universe" : "ws-close"))}>Universe</button>{nav ? ` > ${nav.planet} > ${nav.moon}` : ` > ${title}`}</span>
        <button onClick={() => window.dispatchEvent(new Event("ws-close"))}>{"\u2190 Back to "}{nav ? nav.planet : "Universe"}</button>
      </div>
      <div className={nav ? "layout with-side" : "layout"}>
        {nav && <aside>
          <h2>{nav.planet}</h2>
          <nav aria-label="Sections">{nav.moons.map((m) =>
            <button key={m} aria-current={m === nav.moon ? "page" : undefined} onClick={() => nav.select(m)}>{m}</button>)}</nav>
        </aside>}
        <main>
          <h1>{nav ? nav.moon : title}</h1><p className="muted">{subtitle}</p>
          {children}
        </main>
      </div>
    </div>,
    document.body,
  );
}