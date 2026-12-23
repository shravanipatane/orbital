import { useState, type ReactNode } from "react";

const API = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";
const plainFetch = window.fetch.bind(window);

window.fetch = (input, init = {}) => {
  if (!String(input).startsWith(API)) return plainFetch(input, init);
  const headers = new Headers(init.headers);
  if (!headers.get("X-API-Key")) headers.set("X-API-Key", sessionStorage.getItem("mk") || "");
  return plainFetch(input, { ...init, headers });
};

// Plain links cannot send the key, so CSV downloads are fetched instead.
document.addEventListener("click", async (event) => {
  const link = (event.target as HTMLElement).closest?.("a");
  if (!link || !link.href.endsWith("/export.csv")) return;
  event.preventDefault();
  const res = await window.fetch(link.href);
  if (!res.ok) return window.alert("Download failed.");
  const file = document.createElement("a");
  file.href = URL.createObjectURL(await res.blob());
  file.download = "roster.csv";
  file.click();
});

export default function Login({ children }: { children: ReactNode }) {
  const [signedIn, setSignedIn] = useState(() => !!sessionStorage.getItem("mk"));
  const [key, setKey] = useState("");
  const [message, setMessage] = useState("");
  if (signedIn) return <>{children}</>;

  async function signIn() {
    setMessage("Checking...");
    try {
      const res = await plainFetch(`${API}/api/rosters`, { headers: { "X-API-Key": key } });
      if (!res.ok) return setMessage("That key was not accepted.");
      sessionStorage.setItem("mk", key);
      setSignedIn(true);
    } catch {
      setMessage("Cannot reach the server.");
    }
  }
  return (
    <div style={{ minHeight: "100vh", display: "grid", placeContent: "center", gap: 12, textAlign: "center", background: "#05040b", color: "#e8e6ff" }}>
      <img src="/orbital-logo.png" alt="" width={96} height={96} style={{ margin: "0 auto" }} />
      <h1 style={{ fontSize: 32, letterSpacing: ".25em" }}>ORBITAL</h1>
      <p>Smart Workforce &amp; Roster Management System</p>
      <input type="password" placeholder="Access key" value={key} onChange={(e) => setKey(e.target.value)} onKeyDown={(e) => e.key === "Enter" && signIn()} style={{ padding: 8, border: "1px solid #7c3aed" }} />
      <button onClick={signIn} style={{ padding: 8, background: "#7c3aed" }}>Sign in</button>
      <p role="status">{message}</p>
    </div>
  );
}