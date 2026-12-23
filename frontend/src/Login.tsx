import { useEffect, useState, type ReactNode } from "react";

const API = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";
type User = { id: number; email: string; full_name: string; role: string; is_active: boolean };
const plainFetch = window.fetch.bind(window);
let token = "";
let pending: Promise<User | null> | null = null;
const auth = (path: string, body?: object) => plainFetch(`${API}/api/auth/${path}`, {
  method: "POST", credentials: "include", headers: { "Content-Type": "application/json", "X-Orbital": "1" },
  body: body ? JSON.stringify(body) : undefined,
});
function refresh() {
  pending ??= auth("refresh").then(async (r) => {
    const data = r.ok ? await r.json() : null;
    token = data?.access_token ?? "";
    return (data?.user ?? null) as User | null;
  }).finally(() => { pending = null; });
  return pending;
}
window.fetch = async (input, init = {}) => {
  if (!String(input).startsWith(API)) return plainFetch(input, init);
  const send = () => {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token}`);
    return plainFetch(input, { ...init, headers });
  };
  const res = await send();
  if (res.status !== 401) return res;
  if (await refresh()) return send();
  window.location.reload();
  return res;
};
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

const box = { padding: 10, borderRadius: 8, border: "1px solid #7c3aed", background: "#121735", color: "#e8e6ff" } as const;
const main = { ...box, background: "#6d28d9", cursor: "pointer" } as const;

function Users({ close }: { close: () => void }) {
  const [list, setList] = useState<User[]>([]);
  const [f, setF] = useState({ full_name: "", email: "", password: "", role: "viewer" });
  const [note, setNote] = useState("");
  const call = async (path: string, method = "GET", body?: object) => {
    const res = await window.fetch(`${API}/api/users${path}`, { method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Check the values. Passwords need 12+ characters.");
    return data;
  };
  const run = async (task: () => Promise<unknown>) => {
    try { await task(); setList(await call("")); } catch (e) { setNote((e as Error).message); }
  };
  useEffect(() => { run(async () => {}); }, []);
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 2147483647, overflow: "auto", padding: 32, background: "#070a1c", color: "#e8e6ff" }}>
      <button style={box} onClick={close}>Close</button>
      <h1 style={{ fontSize: 26, margin: "16px 0" }}>User Management</h1>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {(["full_name", "email", "password"] as const).map((k) => <input key={k} style={box} placeholder={k.replace("_", " ")} type={k === "password" ? "password" : "text"} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />)}
        <select style={box} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="viewer">Viewer</option><option value="manager">Manager</option></select>
        <button style={main} onClick={() => run(async () => { await call("", "POST", f); setNote("User created."); })}>Create user</button>
      </div>
      <p role="status" style={{ wordBreak: "break-all", margin: "12px 0" }}>{note}</p>
      {list.map((u) => <div key={u.id} style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", padding: 10, borderBottom: "1px solid #2a3160" }}>
        <span style={{ flex: 1 }}>{u.full_name} ({u.email}) - {u.role}{u.is_active ? "" : ", inactive"}</span>
        {u.role !== "admin" && <>
          <button style={box} onClick={() => run(() => call(`/${u.id}`, "PATCH", { role: u.role === "viewer" ? "manager" : "viewer" }))}>Make {u.role === "viewer" ? "Manager" : "Viewer"}</button>
          <button style={box} onClick={() => window.confirm("Change this account's status?") && run(() => call(`/${u.id}`, "PATCH", { is_active: !u.is_active }))}>{u.is_active ? "Deactivate" : "Activate"}</button>
          <button style={box} onClick={() => run(async () => { const d = await call(`/${u.id}/reset-link`, "POST"); setNote(`Send privately (30 min): ${location.origin}/#reset=${d.token}`); })}>Reset link</button>
        </>}
      </div>)}
    </div>
  );
}

export default function Login({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [reset] = useState(() => location.hash.startsWith("#reset=") ? location.hash.slice(7) : "");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [manage, setManage] = useState(false);

  useEffect(() => { refresh().then(setUser).catch(() => setUser(null)); }, []);
  useEffect(() => { document.body.dataset.role = user?.role ?? ""; }, [user]);

  async function submit() {
    setBusy(true); setMessage("");
    try {
      const res = await auth(reset ? "reset" : "login", reset ? { token: reset, password } : { email, password, remember });
      const data = await res.json();
      if (!res.ok) setMessage(typeof data.detail === "string" ? data.detail : "Use at least 12 characters.");
      else if (reset) { history.replaceState(null, "", "/"); location.reload(); }
      else { token = data.access_token; setUser(data.user); setPassword(""); }
    } catch { setMessage("Cannot reach the server."); }
    setBusy(false);
  }

  if (user === undefined) return <p style={{ padding: 40 }}>Loading...</p>;
  if (user && !reset) return <>
    {children}
    <details style={{ position: "fixed", right: 16, top: 16, zIndex: 70, ...box }}>
      <summary style={{ cursor: "pointer" }}>{user.full_name} ({user.role})</summary>
      <p style={{ margin: "8px 0" }}>{user.email}</p>
      {user.role === "admin" && <button style={box} onClick={() => setManage(true)}>Manage users</button>}{" "}
      <button style={box} onClick={async () => { await auth("logout"); location.reload(); }}>Log out</button>
    </details>
    {manage && <Users close={() => setManage(false)} />}
  </>;
  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 16, color: "#e8e6ff", background: "radial-gradient(800px 500px at 80% 0%, #4c1d9577, transparent), #05040b" }}>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }} style={{ display: "grid", gap: 14, width: "min(360px, 100%)", padding: 28, borderRadius: 18, border: "1px solid #2a3160", background: "#111633dd", textAlign: "center" }}>
        <img src="/orbital-logo.png" alt="" width={72} height={72} style={{ margin: "0 auto" }} />
        <h1 style={{ fontSize: 28, letterSpacing: ".25em" }}>ORBITAL</h1>
        {!reset && <input style={box} type="email" required autoComplete="username" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} />}
        <input style={box} type={show ? "text" : "password"} required autoComplete={reset ? "new-password" : "current-password"} placeholder={reset ? "New password (12+ characters)" : "Password"} value={password} onChange={(e) => setPassword(e.target.value)} />
        <label><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show password</label>
        {!reset && <label><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Remember me for 30 days</label>}
        <button style={main} disabled={busy}>{busy ? "Please wait..." : reset ? "Set new password" : "Log in"}</button>
        {!reset && <button type="button" style={{ ...box, border: 0, cursor: "pointer" }} onClick={() => setMessage("Ask your Admin for a password reset link.")}>Forgot password?</button>}
        <p role="alert">{message}</p>
      </form>
    </div>
  );
}