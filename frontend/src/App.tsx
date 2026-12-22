
import { useEffect, useState } from "react";
import { checkBackend } from "./services/api";
import "./App.css";

function App() {
  const [status, setStatus] = useState("Connecting...");

  useEffect(() => {
    checkBackend()
      .then(() => setStatus("Backend connected"))
      .catch(() => setStatus("Backend unavailable"));
  }, []);

  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-[#080612] text-white">
      <p className="text-sm tracking-[0.5em] text-violet-300">
        WORKFORCE INTELLIGENCE
      </p>

      <h1 className="mt-4 text-6xl font-bold tracking-widest">
        ORBITAL
      </h1>

      <p className="mt-4 text-gray-400">
        Your universe of workforce operations.
      </p>

      <div className="mt-8 rounded-xl border border-violet-500/30 bg-violet-500/10 px-6 py-3">
        {status}
      </div>
    </main>
  );
}

export default App;
