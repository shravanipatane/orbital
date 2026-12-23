import { useEffect, useState } from "react";
import Universe from "./universe/Universe";
import Operations from "./Operations";
import DataManager from "./DataManager";
import Login from "./Login";

function App() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(false);
  useEffect(() => {
    const close = () => { setOpen(false); setData(false); };
    window.addEventListener("ws-close", close);
    return () => window.removeEventListener("ws-close", close);
  }, []);
  return (
    <Login>
      <Universe />
      {open && <Operations />}
      {data && <DataManager />}
      <button onClick={() => { setData(!data); setOpen(false); }} style={{ position: "fixed", left: 16, bottom: 16, zIndex: 60, padding: "10px 16px", borderRadius: 20, background: "#0e7490", color: "white" }}>
        {data ? "Close data" : "Manage data"}
      </button>
      <button onClick={() => setOpen(!open)} style={{ position: "fixed", right: 16, bottom: 16, zIndex: 60, padding: "10px 16px", borderRadius: 20, background: "#7c3aed", color: "white" }}>
        {open ? "Back to universe" : "Roster operations"}
      </button>
    </Login>
  );
}

export default App;