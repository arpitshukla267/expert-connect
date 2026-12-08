"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  Layers,
  CalendarDays,
  Clock3,
  CheckCircle2,
  Video,
  LogOut,
  Settings2,
  AlertCircle,
  Check,
  UserRound,
  ArrowUpRight,
  ShieldCheck,
  Radio,
  X,
} from "lucide-react";
import { api } from "@/lib/client";
import { User, HostDashboard, PoolSession, dateTime } from "@/lib/domain";

export function HostPanel({ user }: { user: User }) {
  const [data, setData] = useState<HostDashboard | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("Overview");
  const [poolFilter, setPoolFilter] = useState<"live" | "upcoming" | "all">("live");
  const [assignedFilter, setAssignedFilter] = useState<"all" | "active" | "upcoming" | "past">("all");
  const [updating, setUpdating] = useState<string | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleMsg, setGoogleMsg] = useState("");

  // Confirmation Modal state for Sessions Pool
  const [confirmSession, setConfirmSession] = useState<PoolSession | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = async () => {
    try {
      const d = await api<HostDashboard>("host/dashboard");
      setData(d);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const handleLogout = async () => {
    try {
      await api("auth/logout", {});
    } catch {
      // Ignore logout errors and redirect anyway
    }
    window.location.assign("/");
  };

  const handleConfirmJoin = async (bookingId: string) => {
    setClaiming(true);
    setClaimError("");
    try {
      const res = await api<{ ok: boolean; bookingId: string; meetLink?: string }>("host/pool/join", {
        bookingId,
      });
      // Open Google Meet in a new tab
      if (res.meetLink) {
        window.open(res.meetLink, "_blank");
      }
      setConfirmSession(null);
      setNotice("You have successfully joined and claimed this session! It is now in your Assigned Meetings.");
      await refresh();
      setTab("Assigned Meetings");
    } catch (err) {
      setClaimError((err as Error).message || "Failed to join session.");
    } finally {
      setClaiming(false);
    }
  };

  const updateStatus = async (assignmentId: string, status: string, notes?: string) => {
    setUpdating(assignmentId);
    try {
      await api(`host/assignments/${assignmentId}/status`, { status, notes });
      await refresh();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setUpdating(null);
    }
  };

  const handleConnectGoogle = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setGoogleBusy(true);
    setGoogleMsg("");
    const f = new FormData(e.currentTarget);
    try {
      const res = await api<{ ok: boolean; message: string }>("host/google/setup", {
        clientId: f.get("clientId"),
        clientSecret: f.get("clientSecret"),
        refreshToken: f.get("refreshToken"),
        calendarId: f.get("calendarId") || "primary",
      });
      setGoogleMsg(res.message || "Google Meet connected!");
      await refresh();
    } catch (err) {
      setGoogleMsg((err as Error).message);
    } finally {
      setGoogleBusy(false);
    }
  };

  if (error) {
    return (
      <main className="shell dashboard-layout">
        <aside className="dashboard-sidebar">
          <button className="logout-button" onClick={handleLogout}>
            <LogOut size={17} />
            Sign out
          </button>
        </aside>
        <section className="dashboard-main">
          <p className="form-error" role="alert">
            Failed to load host dashboard: {error}
          </p>
        </section>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="shell dashboard-layout">
        <aside className="dashboard-sidebar">
          <p className="muted" style={{ padding: "10px" }}>Loading…</p>
        </aside>
        <section className="dashboard-main">
          <p role="status">Opening your host space…</p>
        </section>
      </main>
    );
  }

  const now = Date.now() / 1000;

  // Pool filtering
  const pool = data.pool || [];
  // For this host, pool sessions that are not claimed by this host yet
  // (sessions claimed by this host are removed from this host's pool and in Assigned Meetings)
  const availablePool = pool.filter((p) => !p.is_claimed_by_me);

  const poolLive = availablePool.filter((p) => p.is_live);
  const poolUpcoming = availablePool.filter((p) => p.is_upcoming || (!p.is_live && p.start_at > now));

  const displayedPool =
    poolFilter === "live"
      ? poolLive
      : poolFilter === "upcoming"
      ? poolUpcoming
      : availablePool;

  // Assigned meetings filtering
  const upcomingAssigned = data.assignments.filter(
    (a) => a.status === "ASSIGNED" && a.booking.start_at > now - 1800
  );
  const activeAssigned = data.assignments.filter(
    (a) =>
      a.status === "JOINED" ||
      (a.status === "ASSIGNED" &&
        a.booking.start_at <= now + 900 &&
        a.booking.end_at >= now - 600)
  );
  const pastAssigned = data.assignments.filter(
    (a) => a.status === "COMPLETED" || a.status === "CANCELLED" || a.booking.end_at < now - 600
  );

  const displayedAssigned =
    assignedFilter === "all"
      ? data.assignments
      : assignedFilter === "active"
      ? activeAssigned
      : assignedFilter === "upcoming"
      ? upcomingAssigned
      : pastAssigned;

  const nav = [
    ["Overview", LayoutDashboard],
    ["Sessions Pool", Layers],
    ["Assigned Meetings", Video],
    ["Google Meet Setup", Settings2],
    ["Account", UserRound],
  ] as const;

  const initials = user.name
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("");

  return (
    <main className="shell dashboard-layout">
      {/* Confirmation Modal for Joining from Sessions Pool */}
      {confirmSession && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(17, 24, 39, 0.6)",
            backdropFilter: "blur(3px)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
          onClick={() => {
            setConfirmSession(null);
            setClaimError("");
          }}
        >
          <div
            style={{
              backgroundColor: "#ffffff",
              borderRadius: "16px",
              maxWidth: "520px",
              width: "100%",
              padding: "24px",
              boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2), 0 10px 10px -5px rgba(0, 0, 0, 0.04)",
              border: "1px solid #e5e7eb",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <h3 style={{ margin: 0, color: "#111827", fontSize: "1.25rem", fontWeight: 700 }}>
                Confirm Session Moderation
              </h3>
              <button
                type="button"
                onClick={() => {
                  setConfirmSession(null);
                  setClaimError("");
                }}
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  color: "#6b7280",
                  padding: "4px",
                  display: "flex",
                }}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ background: "#f9fafb", borderRadius: "10px", padding: "14px 16px", marginBottom: "16px", border: "1px solid #e5e7eb" }}>
              <h4 style={{ margin: "0 0 6px 0", color: "#111827", fontSize: "1.05rem", fontWeight: 600 }}>
                {confirmSession.service_title}
              </h4>
              <p style={{ margin: "0 0 4px 0", color: "#374151", fontSize: "0.9rem" }}>
                <strong>Consultant:</strong> <span style={{ color: "#111827" }}>{confirmSession.expert_name}</span>
                {" · "}
                <strong>Customer:</strong> <span style={{ color: "#111827" }}>{confirmSession.customer_name}</span>
              </p>
              <p style={{ margin: 0, color: "#4b5563", fontSize: "0.85rem", display: "flex", alignItems: "center", gap: "6px" }}>
                <CalendarDays size={14} />
                {dateTime(confirmSession.start_at)} – {dateTime(confirmSession.end_at)}
              </p>
            </div>

            <div style={{ marginBottom: "20px", color: "#374151", fontSize: "0.9rem", lineHeight: 1.5 }}>
              <p style={{ margin: "0 0 8px 0" }}>
                Are you sure you want to join and moderate this consultation?
              </p>
              <ul style={{ margin: 0, paddingLeft: "20px", color: "#4b5563", fontSize: "0.85rem" }}>
                <li>You will be assigned as the exclusive host for this session.</li>
                <li>This session will show as <strong>In Progress</strong> for other hosts so they cannot join.</li>
                <li>It will be removed from your available pool and added to your <strong>Assigned Meetings</strong>.</li>
                <li>The Google Meet video room will open in a new tab.</li>
              </ul>
            </div>

            {claimError && (
              <p style={{ margin: "0 0 16px 0", padding: "8px 12px", background: "#fef2f2", color: "#991b1b", borderRadius: "6px", fontSize: "0.85rem" }}>
                {claimError}
              </p>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
              <button
                type="button"
                className="action-button secondary"
                onClick={() => {
                  setConfirmSession(null);
                  setClaimError("");
                }}
                style={{ padding: "8px 16px" }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="action-button"
                disabled={claiming}
                onClick={() => handleConfirmJoin(confirmSession.id)}
                style={{ padding: "8px 18px", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: "6px" }}
              >
                <Video size={16} />
                {claiming ? "Joining…" : "Confirm & Join"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Standard Dashboard Sidebar */}
      <aside className="dashboard-sidebar">
        <div className="account-card">
          <span className="avatar-circle">{initials}</span>
          <h2>{user.name}</h2>
          <p style={{ color: "#4b5563", fontSize: "0.85rem", marginTop: "4px" }}>
            Session Host & Moderator
          </p>
        </div>

        <nav aria-label="Host Dashboard Navigation">
          {nav.map(([label, Icon]) => (
            <button
              key={label}
              onClick={() => {
                setTab(label);
                setError("");
                setNotice("");
              }}
              className={tab === label ? "active" : ""}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </nav>

        {/* Sidebar Logout Button */}
        <button
          className="logout-button"
          onClick={handleLogout}
          title="Sign out of your host account"
          style={{ cursor: "pointer" }}
        >
          <LogOut size={17} />
          Sign out
        </button>
      </aside>

      {/* Main Content Area */}
      <section className="dashboard-main">
        <header className="dashboard-heading" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <p className="eyebrow" style={{ color: "#e11d48", fontWeight: 700 }}>
              YOUR SPACE · HOST & MODERATOR
            </p>
            <h1 style={{ color: "#111827", margin: "4px 0" }}>
              {tab === "Overview" ? `Welcome back, ${user.name.split(" ")[0]}.` : tab}
            </h1>
            <p style={{ color: "#4b5563" }}>
              {tab === "Overview"
                ? "Monitor and moderate live sessions to maintain platform community standards."
                : tab === "Sessions Pool"
                ? "Common pool of all booked consultations. Available to all hosts to join and moderate."
                : tab === "Assigned Meetings"
                ? "All consultation sessions claimed by and assigned to you."
                : tab === "Google Meet Setup"
                ? "Configure the shared Google Calendar & Meet integration used across all hosts."
                : "Your profile details and session security."}
            </p>
          </div>

          <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
            <button
              className="action-button secondary"
              onClick={handleLogout}
              style={{ padding: "8px 14px", fontSize: "0.875rem", display: "inline-flex", alignItems: "center", gap: "6px" }}
              title="Sign out"
            >
              <LogOut size={15} />
              Sign out
            </button>
            <Link href="/" className="circle-button" aria-label="Explore marketplace">
              <ArrowUpRight size={21} />
            </Link>
          </div>
        </header>

        {notice && (
          <div
            style={{
              marginBottom: "1.5rem",
              background: "#ecfdf5",
              border: "1px solid #a7f3d0",
              padding: "12px 16px",
              borderRadius: "10px",
              color: "#065f46",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              fontSize: "0.9rem",
            }}
          >
            <span>{notice}</span>
            <button
              onClick={() => setNotice("")}
              style={{ background: "none", border: 0, color: "#047857", cursor: "pointer", fontWeight: 700 }}
            >
              ✕
            </button>
          </div>
        )}

        {/* Global Google Status Notice */}
        {data.googleIntegration?.connected ? (
          <div
            style={{
              marginBottom: "1.5rem",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              background: "#ecfdf5",
              border: "1px solid #a7f3d0",
              padding: "10px 16px",
              borderRadius: "10px",
              color: "#065f46",
              fontSize: "0.875rem",
            }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <Check size={18} style={{ color: "#059669", flexShrink: 0 }} />
              <span>
                <strong>Shared Google Meet Active:</strong> All consultations automatically provision Google Meet video rooms.
                {data.googleIntegration.connectedBy && (
                  <span style={{ color: "#047857" }}> (Configured by {data.googleIntegration.connectedBy})</span>
                )}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setTab("Google Meet Setup")}
              className="text-link"
              style={{ fontSize: "0.8rem", color: "#047857", textDecoration: "underline", background: "none", border: 0, cursor: "pointer" }}
            >
              View Settings
            </button>
          </div>
        ) : (
          <div
            style={{
              marginBottom: "1.5rem",
              background: "#fffbeb",
              border: "1px solid #fde68a",
              padding: "12px 16px",
              borderRadius: "10px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: "10px", color: "#92400e", fontSize: "0.875rem" }}>
              <AlertCircle size={20} style={{ color: "#d97706", flexShrink: 0 }} />
              <span>
                <strong>Google Meet Setup Required:</strong> Connect the shared Google Calendar & Meet integration so consultation rooms are created automatically.
              </span>
            </span>
            <button
              type="button"
              onClick={() => setTab("Google Meet Setup")}
              className="action-button secondary"
              style={{ fontSize: "0.8rem", padding: "6px 12px" }}
            >
              Configure Now
            </button>
          </div>
        )}

        {/* TAB 1: OVERVIEW */}
        {tab === "Overview" && (
          <>
            <div className="stat-grid">
              <article>
                <span style={{ color: "#4b5563", fontSize: "0.875rem", fontWeight: 500 }}>
                  Available in Pool
                </span>
                <strong style={{ color: "#e11d48", fontSize: "2rem", fontWeight: 700 }}>
                  {pool.filter((p) => !p.is_claimed).length}
                </strong>
                <Layers size={20} />
              </article>
              <article>
                <span style={{ color: "#4b5563", fontSize: "0.875rem", fontWeight: 500 }}>
                  My Active Sessions
                </span>
                <strong style={{ color: "#2563eb", fontSize: "2rem", fontWeight: 700 }}>
                  {activeAssigned.length}
                </strong>
                <Clock3 size={20} />
              </article>
              <article>
                <span style={{ color: "#4b5563", fontSize: "0.875rem", fontWeight: 500 }}>
                  My Completed Sessions
                </span>
                <strong style={{ color: "#059669", fontSize: "2rem", fontWeight: 700 }}>
                  {pastAssigned.length}
                </strong>
                <CheckCircle2 size={20} />
              </article>
            </div>

            {/* Quick Link to Sessions Pool */}
            <div
              style={{
                marginTop: "1.5rem",
                padding: "16px 20px",
                background: "#fff1f2",
                border: "1px solid #fecdd3",
                borderRadius: "12px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "12px",
              }}
            >
              <div>
                <h3 style={{ margin: "0 0 4px 0", color: "#9f1239", fontSize: "1.05rem", fontWeight: 700 }}>
                  Sessions Pool ({pool.filter((p) => !p.is_claimed).length} unassigned sessions waiting)
                </h3>
                <p style={{ margin: 0, color: "#be123c", fontSize: "0.875rem" }}>
                  Join live or upcoming consultations to monitor and moderate them.
                </p>
              </div>
              <button
                className="action-button"
                onClick={() => setTab("Sessions Pool")}
                style={{ padding: "8px 18px", fontSize: "0.875rem", display: "inline-flex", alignItems: "center", gap: "6px" }}
              >
                <Layers size={16} />
                Open Sessions Pool
              </button>
            </div>

            {/* Live Active Sessions Requiring Moderation */}
            {activeAssigned.length > 0 && (
              <div className="panel" style={{ marginTop: "1.5rem", border: "2px solid #93c5fd", background: "#f0f9ff" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                  <h2 style={{ color: "#1e3a8a", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
                    <Video size={20} style={{ color: "#2563eb" }} />
                    Active Sessions Requiring Moderation
                  </h2>
                  <span
                    style={{
                      background: "#2563eb",
                      color: "#fff",
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      padding: "4px 10px",
                      borderRadius: "999px",
                    }}
                  >
                    LIVE NOW
                  </span>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                  {activeAssigned.map((a) => (
                    <div
                      key={a.id}
                      style={{
                        background: "#ffffff",
                        border: "1px solid #bfdbfe",
                        borderRadius: "12px",
                        padding: "1.25rem",
                        boxShadow: "0 2px 8px rgba(37, 99, 235, 0.08)",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "8px" }}>
                        <div>
                          <h3 style={{ margin: "0 0 6px 0", color: "#111827", fontSize: "1.15rem", fontWeight: 600 }}>
                            {a.booking.service_title}
                          </h3>
                          <p style={{ margin: "0 0 6px 0", color: "#374151", fontSize: "0.95rem" }}>
                            <strong style={{ color: "#111827" }}>Consultant:</strong>{" "}
                            <span style={{ color: "#1f2937", fontWeight: 600 }}>{a.booking.expert_name || "Consultant"}</span>
                            {"  ·  "}
                            <strong style={{ color: "#111827" }}>Customer:</strong>{" "}
                            <span style={{ color: "#1f2937", fontWeight: 600 }}>{a.booking.customer_name || "Client"}</span>
                          </p>
                          <p style={{ margin: 0, color: "#4b5563", fontSize: "0.875rem", display: "flex", alignItems: "center", gap: "6px" }}>
                            <CalendarDays size={15} style={{ color: "#6b7280" }} />
                            <span>{dateTime(a.booking.start_at)} – {dateTime(a.booking.end_at)}</span>
                          </p>
                        </div>

                        <span
                          style={{
                            padding: "4px 12px",
                            borderRadius: "999px",
                            fontSize: "0.75rem",
                            fontWeight: 700,
                            background: a.status === "JOINED" ? "#dbeafe" : "#fef3c7",
                            color: a.status === "JOINED" ? "#1e40af" : "#92400e",
                          }}
                        >
                          {a.status === "JOINED" ? "IN PROGRESS (JOINED)" : "ASSIGNED (NOT JOINED)"}
                        </span>
                      </div>

                      <div style={{ display: "flex", gap: "12px", marginTop: "1rem", flexWrap: "wrap", alignItems: "center" }}>
                        {a.booking.meet_link ? (
                          <a
                            href={a.booking.meet_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="action-button"
                            style={{
                              textDecoration: "none",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "8px",
                              padding: "10px 18px",
                              fontWeight: 600,
                            }}
                          >
                            <Video size={18} />
                            Join Google Meet (Moderator)
                          </a>
                        ) : (
                          <span style={{ color: "#6b7280", fontSize: "0.875rem" }}>
                            Google Meet link will appear shortly.
                          </span>
                        )}

                        {a.status === "ASSIGNED" && (
                          <button
                            className="action-button secondary"
                            onClick={() => updateStatus(a.id, "JOINED")}
                            disabled={updating === a.id}
                            style={{ padding: "10px 16px" }}
                          >
                            {updating === a.id ? "Updating…" : "Mark Joined"}
                          </button>
                        )}

                        {a.status === "JOINED" && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const f = new FormData(e.currentTarget);
                              updateStatus(a.id, "COMPLETED", f.get("notes") as string);
                            }}
                            style={{ display: "flex", gap: "8px", alignItems: "center", flex: 1, minWidth: "280px" }}
                          >
                            <input
                              name="notes"
                              placeholder="Moderation notes (e.g. Session ran smoothly, professional conduct)..."
                              defaultValue={a.notes || ""}
                              style={{
                                flex: 1,
                                padding: "9px 12px",
                                border: "1px solid #d1d5db",
                                borderRadius: "8px",
                                color: "#111827",
                                fontSize: "0.875rem",
                              }}
                            />
                            <button
                              type="submit"
                              className="action-button secondary"
                              disabled={updating === a.id}
                              style={{ whiteSpace: "nowrap", padding: "9px 14px" }}
                            >
                              <Check size={16} />
                              {updating === a.id ? "Saving…" : "Mark Complete"}
                            </button>
                          </form>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* TAB 2: SESSIONS POOL (COMMON QUEUE ACROSS ALL HOSTS) */}
        {tab === "Sessions Pool" && (
          <div className="panel">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem", marginBottom: "1.5rem" }}>
              <div>
                <h2 style={{ color: "#111827", margin: "0 0 4px 0", display: "flex", alignItems: "center", gap: "8px" }}>
                  <Layers size={22} style={{ color: "#e11d48" }} />
                  Sessions Pool
                </h2>
                <p style={{ margin: 0, color: "#4b5563", fontSize: "0.875rem" }}>
                  Shared pool of all booked consultations. Claim and join a session to moderate it.
                </p>
              </div>

              {/* Sub-options: Live and Upcoming */}
              <div style={{ display: "flex", gap: "8px", background: "#f3f4f6", padding: "4px", borderRadius: "10px" }}>
                <button
                  type="button"
                  onClick={() => setPoolFilter("live")}
                  style={{
                    padding: "6px 14px",
                    borderRadius: "8px",
                    fontSize: "0.875rem",
                    fontWeight: poolFilter === "live" ? 700 : 500,
                    border: "none",
                    background: poolFilter === "live" ? "#ffffff" : "transparent",
                    color: poolFilter === "live" ? "#111827" : "#4b5563",
                    boxShadow: poolFilter === "live" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  <Radio size={14} style={{ color: "#e11d48" }} />
                  Live ({poolLive.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPoolFilter("upcoming")}
                  style={{
                    padding: "6px 14px",
                    borderRadius: "8px",
                    fontSize: "0.875rem",
                    fontWeight: poolFilter === "upcoming" ? 700 : 500,
                    border: "none",
                    background: poolFilter === "upcoming" ? "#ffffff" : "transparent",
                    color: poolFilter === "upcoming" ? "#111827" : "#4b5563",
                    boxShadow: poolFilter === "upcoming" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  <CalendarDays size={14} style={{ color: "#2563eb" }} />
                  Upcoming ({poolUpcoming.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPoolFilter("all")}
                  style={{
                    padding: "6px 14px",
                    borderRadius: "8px",
                    fontSize: "0.875rem",
                    fontWeight: poolFilter === "all" ? 700 : 500,
                    border: "none",
                    background: poolFilter === "all" ? "#ffffff" : "transparent",
                    color: poolFilter === "all" ? "#111827" : "#4b5563",
                    boxShadow: poolFilter === "all" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                    cursor: "pointer",
                  }}
                >
                  All ({availablePool.length})
                </button>
              </div>
            </div>

            {displayedPool.length === 0 ? (
              <div className="empty-state" style={{ padding: "3rem 1rem", textAlign: "center" }}>
                <Layers size={40} style={{ color: "#9ca3af", margin: "0 auto 12px" }} />
                <h3 style={{ color: "#111827", margin: "0 0 6px 0" }}>
                  No {poolFilter === "all" ? "" : poolFilter} sessions in pool
                </h3>
                <p style={{ color: "#4b5563", margin: 0 }}>
                  {poolFilter === "live"
                    ? "There are currently no live sessions requiring a host."
                    : poolFilter === "upcoming"
                    ? "There are currently no upcoming sessions in the pool."
                    : "No booked sessions are currently waiting in the pool."}
                </p>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                {displayedPool.map((session) => {
                  const isClaimedByOther = session.is_claimed && !session.is_claimed_by_me;
                  const isAvailable = !session.is_claimed;

                  return (
                    <div
                      key={session.id}
                      style={{
                        background: isClaimedByOther ? "#f9fafb" : "#ffffff",
                        border: "1px solid",
                        borderColor: isClaimedByOther ? "#e5e7eb" : session.is_live ? "#fca5a5" : "#e5e7eb",
                        borderRadius: "12px",
                        padding: "1.25rem",
                        boxShadow: "0 1px 4px rgba(0, 0, 0, 0.04)",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "10px" }}>
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                            <h3 style={{ margin: 0, color: "#111827", fontSize: "1.1rem", fontWeight: 700 }}>
                              {session.service_title}
                            </h3>
                            {session.is_live && (
                              <span
                                style={{
                                  background: "#fee2e2",
                                  color: "#dc2626",
                                  fontSize: "0.7rem",
                                  fontWeight: 700,
                                  padding: "2px 8px",
                                  borderRadius: "999px",
                                }}
                              >
                                LIVE NOW
                              </span>
                            )}
                          </div>
                          <p style={{ margin: "0 0 6px 0", color: "#374151", fontSize: "0.95rem" }}>
                            <strong style={{ color: "#111827" }}>Consultant:</strong>{" "}
                            <span style={{ color: "#1f2937", fontWeight: 600 }}>{session.expert_name || "Consultant"}</span>
                            {"  ·  "}
                            <strong style={{ color: "#111827" }}>Customer:</strong>{" "}
                            <span style={{ color: "#1f2937", fontWeight: 600 }}>{session.customer_name || "Client"}</span>
                          </p>
                          <p style={{ margin: 0, color: "#4b5563", fontSize: "0.875rem", display: "flex", alignItems: "center", gap: "6px" }}>
                            <CalendarDays size={15} style={{ color: "#6b7280" }} />
                            <span>{dateTime(session.start_at)} – {dateTime(session.end_at)}</span>
                          </p>
                        </div>

                        {/* Status Badge */}
                        <div>
                          {isClaimedByOther ? (
                            <span
                              style={{
                                padding: "4px 12px",
                                borderRadius: "999px",
                                fontSize: "0.75rem",
                                fontWeight: 700,
                                background: "#dbeafe",
                                color: "#1e40af",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "5px",
                              }}
                            >
                              IN PROGRESS · Host: {session.host_name || "Assigned"}
                            </span>
                          ) : (
                            <span
                              style={{
                                padding: "4px 12px",
                                borderRadius: "999px",
                                fontSize: "0.75rem",
                                fontWeight: 700,
                                background: "#fef3c7",
                                color: "#92400e",
                              }}
                            >
                              AVAILABLE · Needs Host
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Card Action Row */}
                      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "1rem" }}>
                        {isAvailable ? (
                          <button
                            type="button"
                            className="action-button"
                            onClick={() => {
                              setConfirmSession(session);
                              setClaimError("");
                            }}
                            style={{
                              padding: "9px 20px",
                              fontWeight: 700,
                              fontSize: "0.875rem",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "8px",
                            }}
                          >
                            <Video size={16} />
                            Join
                          </button>
                        ) : (
                          <span
                            style={{
                              fontSize: "0.85rem",
                              color: "#6b7280",
                              fontStyle: "italic",
                              padding: "6px 0",
                            }}
                          >
                            Claimed by {session.host_name || "another host"} · 1 host per session
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: ASSIGNED MEETINGS */}
        {tab === "Assigned Meetings" && (
          <div className="panel">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem", marginBottom: "1.5rem" }}>
              <h2 style={{ color: "#111827", margin: 0 }}>My Assigned Meetings</h2>

              {/* Filter Pills */}
              <div style={{ display: "flex", gap: "8px" }}>
                {(["all", "active", "upcoming", "past"] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setAssignedFilter(f)}
                    style={{
                      padding: "6px 14px",
                      borderRadius: "999px",
                      fontSize: "0.85rem",
                      fontWeight: assignedFilter === f ? 700 : 500,
                      border: "1px solid",
                      borderColor: assignedFilter === f ? "#b13c4a" : "#d1d5db",
                      background: assignedFilter === f ? "#b13c4a" : "#ffffff",
                      color: assignedFilter === f ? "#ffffff" : "#374151",
                      cursor: "pointer",
                      textTransform: "capitalize",
                    }}
                  >
                    {f === "all" ? `All (${data.assignments.length})` : f === "active" ? `Active (${activeAssigned.length})` : f === "upcoming" ? `Upcoming (${upcomingAssigned.length})` : `Past (${pastAssigned.length})`}
                  </button>
                ))}
              </div>
            </div>

            {displayedAssigned.length === 0 ? (
              <div className="empty-state" style={{ padding: "3rem 1rem", textAlign: "center" }}>
                <Video size={40} style={{ color: "#9ca3af", margin: "0 auto 12px" }} />
                <h3 style={{ color: "#111827", margin: "0 0 6px 0" }}>No {assignedFilter} meetings</h3>
                <p style={{ color: "#4b5563", margin: "0 0 1rem 0" }}>
                  {assignedFilter === "active"
                    ? "You do not have any active meetings right now."
                    : assignedFilter === "upcoming"
                    ? "You do not have any upcoming meetings scheduled."
                    : "No meetings found in this view."}
                </p>
                <button
                  type="button"
                  className="action-button secondary"
                  onClick={() => setTab("Sessions Pool")}
                >
                  Go to Sessions Pool to claim a session
                </button>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                {displayedAssigned.map((a) => (
                  <div
                    key={a.id}
                    style={{
                      background: "#ffffff",
                      border: "1px solid #e5e7eb",
                      borderRadius: "12px",
                      padding: "1.25rem",
                      boxShadow: "0 1px 4px rgba(0, 0, 0, 0.04)",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "10px" }}>
                      <div>
                        <h3 style={{ margin: "0 0 6px 0", color: "#111827", fontSize: "1.1rem", fontWeight: 700 }}>
                          {a.booking.service_title}
                        </h3>
                        <p style={{ margin: "0 0 6px 0", color: "#374151", fontSize: "0.95rem" }}>
                          <strong style={{ color: "#111827" }}>Consultant:</strong>{" "}
                          <span style={{ color: "#1f2937", fontWeight: 600 }}>{a.booking.expert_name || "Consultant"}</span>
                          {"  ·  "}
                          <strong style={{ color: "#111827" }}>Customer:</strong>{" "}
                          <span style={{ color: "#1f2937", fontWeight: 600 }}>{a.booking.customer_name || "Client"}</span>
                        </p>
                        <p style={{ margin: 0, color: "#4b5563", fontSize: "0.875rem", display: "flex", alignItems: "center", gap: "6px" }}>
                          <CalendarDays size={15} style={{ color: "#6b7280" }} />
                          <span>{dateTime(a.booking.start_at)} – {dateTime(a.booking.end_at)}</span>
                        </p>
                      </div>

                      <span
                        style={{
                          padding: "4px 12px",
                          borderRadius: "999px",
                          fontSize: "0.75rem",
                          fontWeight: 700,
                          background:
                            a.status === "COMPLETED"
                              ? "#d1fae5"
                              : a.status === "JOINED"
                              ? "#dbeafe"
                              : "#f3f4f6",
                          color:
                            a.status === "COMPLETED"
                              ? "#065f46"
                              : a.status === "JOINED"
                              ? "#1e40af"
                              : "#374151",
                        }}
                      >
                        {a.status}
                      </span>
                    </div>

                    <div style={{ display: "flex", gap: "12px", marginTop: "1rem", flexWrap: "wrap", alignItems: "center" }}>
                      {a.booking.meet_link ? (
                        <a
                          href={a.booking.meet_link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="action-button"
                          style={{
                            textDecoration: "none",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "8px",
                            padding: "9px 16px",
                            fontWeight: 600,
                          }}
                        >
                          <Video size={16} />
                          Join Google Meet (Moderator)
                        </a>
                      ) : (
                        <span style={{ color: "#6b7280", fontSize: "0.875rem" }}>
                          Google Meet link pending preparation.
                        </span>
                      )}

                      {a.status === "ASSIGNED" && (
                        <button
                          className="action-button secondary"
                          onClick={() => updateStatus(a.id, "JOINED")}
                          disabled={updating === a.id}
                          style={{ padding: "9px 14px" }}
                        >
                          {updating === a.id ? "Updating…" : "Mark Joined"}
                        </button>
                      )}

                      {a.status === "JOINED" && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const f = new FormData(e.currentTarget);
                            updateStatus(a.id, "COMPLETED", f.get("notes") as string);
                          }}
                          style={{ display: "flex", gap: "8px", alignItems: "center", flex: 1, minWidth: "300px" }}
                        >
                          <input
                            name="notes"
                            placeholder="Moderation notes (e.g. Session completed professionally)..."
                            defaultValue={a.notes || ""}
                            style={{
                              flex: 1,
                              padding: "8px 12px",
                              border: "1px solid #d1d5db",
                              borderRadius: "8px",
                              color: "#111827",
                              fontSize: "0.875rem",
                            }}
                          />
                          <button
                            type="submit"
                            className="action-button secondary"
                            disabled={updating === a.id}
                            style={{ whiteSpace: "nowrap", padding: "8px 14px" }}
                          >
                            <Check size={16} />
                            {updating === a.id ? "Saving…" : "Mark Complete"}
                          </button>
                        </form>
                      )}
                    </div>

                    {/* Stored Moderation Notes */}
                    {a.notes && (
                      <div
                        style={{
                          marginTop: "12px",
                          padding: "10px 14px",
                          background: "#f9fafb",
                          border: "1px solid #e5e7eb",
                          borderRadius: "8px",
                          fontSize: "0.875rem",
                          color: "#1f2937",
                        }}
                      >
                        <strong style={{ color: "#111827" }}>Moderation Notes:</strong>
                        <p style={{ margin: "4px 0 0 0", color: "#374151" }}>{a.notes}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: GOOGLE MEET SETUP */}
        {tab === "Google Meet Setup" && (
          <div className="panel">
            <h2 style={{ color: "#111827", margin: "0 0 8px 0" }}>Shared Google Calendar & Meet Integration</h2>
            <p style={{ color: "#4b5563", fontSize: "0.95rem", lineHeight: 1.5, marginBottom: "1.5rem" }}>
              ExpertConnect uses a <strong>single shared Google Calendar and Meet infrastructure</strong> across all hosts and consultants.
              Consultation bookings automatically provision video rooms in this calendar.
            </p>

            {data.googleIntegration?.connected ? (
              <div
                style={{
                  background: "#ecfdf5",
                  border: "1px solid #a7f3d0",
                  padding: "16px",
                  borderRadius: "10px",
                  color: "#065f46",
                  marginBottom: "1.5rem",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "6px" }}>
                  <ShieldCheck size={22} style={{ color: "#059669" }} />
                  <strong style={{ fontSize: "1rem" }}>Integration is Connected & Active</strong>
                </div>
                <p style={{ margin: 0, fontSize: "0.875rem" }}>
                  Google Meet links are automatically generated for all confirmed bookings.
                  {data.googleIntegration.connectedBy && (
                    <span> Configured by <strong>{data.googleIntegration.connectedBy}</strong>.</span>
                  )}
                </p>
              </div>
            ) : (
              <div
                style={{
                  background: "#fffbeb",
                  border: "1px solid #fde68a",
                  padding: "16px",
                  borderRadius: "10px",
                  color: "#92400e",
                  marginBottom: "1.5rem",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "6px" }}>
                  <AlertCircle size={22} style={{ color: "#d97706" }} />
                  <strong style={{ fontSize: "1rem" }}>Integration Not Yet Configured</strong>
                </div>
                <p style={{ margin: 0, fontSize: "0.875rem" }}>
                  Please enter your Google Cloud OAuth credentials below to enable automated Google Meet creation.
                </p>
              </div>
            )}

            <form className="stack-form" onSubmit={handleConnectGoogle} style={{ maxWidth: "600px" }}>
              <label>
                Google Client ID
                <input
                  name="clientId"
                  placeholder="123456789-abc.apps.googleusercontent.com"
                  required
                  defaultValue=""
                />
              </label>
              <label>
                Google Client Secret
                <input
                  name="clientSecret"
                  type="password"
                  placeholder="GOCSPX-..."
                  required
                  defaultValue=""
                />
              </label>
              <label>
                Google Refresh Token
                <input
                  name="refreshToken"
                  type="password"
                  placeholder="1//04..."
                  required
                  defaultValue=""
                />
              </label>
              <label>
                Google Calendar ID
                <input
                  name="calendarId"
                  defaultValue={data.googleIntegration?.calendarId || "primary"}
                  placeholder="primary"
                />
              </label>

              {googleMsg && (
                <p
                  className="status-tag"
                  style={{
                    padding: "8px 12px",
                    background: "#f0fdf4",
                    color: "#166534",
                    border: "1px solid #bbf7d0",
                    borderRadius: "6px",
                  }}
                >
                  {googleMsg}
                </p>
              )}

              <button className="action-button" disabled={googleBusy} style={{ marginTop: "1rem" }}>
                {googleBusy ? "Connecting…" : "Save Shared Google Integration"}
              </button>
            </form>
          </div>
        )}

        {/* TAB 5: ACCOUNT */}
        {tab === "Account" && (
          <div className="panel" style={{ maxWidth: "640px" }}>
            <h2 style={{ color: "#111827", margin: "0 0 1rem 0" }}>Host Profile & Security</h2>

            <div style={{ display: "flex", flexDirection: "column", gap: "1rem", marginBottom: "2rem" }}>
              <div style={{ padding: "12px 16px", background: "#f9fafb", borderRadius: "8px", border: "1px solid #e5e7eb" }}>
                <span style={{ color: "#6b7280", fontSize: "0.8rem", textTransform: "uppercase", fontWeight: 600 }}>
                  Full Name
                </span>
                <p style={{ margin: "4px 0 0 0", color: "#111827", fontSize: "1rem", fontWeight: 600 }}>
                  {user.name}
                </p>
              </div>

              <div style={{ padding: "12px 16px", background: "#f9fafb", borderRadius: "8px", border: "1px solid #e5e7eb" }}>
                <span style={{ color: "#6b7280", fontSize: "0.8rem", textTransform: "uppercase", fontWeight: 600 }}>
                  Dedicated Host Login Email
                </span>
                <p style={{ margin: "4px 0 0 0", color: "#111827", fontSize: "1rem", fontWeight: 600 }}>
                  {user.email}
                </p>
                <small style={{ color: "#6b7280" }}>
                  Used to sign in on the public login page with Email OTP.
                </small>
              </div>

              {user.contact_email && (
                <div style={{ padding: "12px 16px", background: "#f9fafb", borderRadius: "8px", border: "1px solid #e5e7eb" }}>
                  <span style={{ color: "#6b7280", fontSize: "0.8rem", textTransform: "uppercase", fontWeight: 600 }}>
                    Profile / Contact Email
                  </span>
                  <p style={{ margin: "4px 0 0 0", color: "#111827", fontSize: "1rem", fontWeight: 600 }}>
                    {user.contact_email}
                  </p>
                </div>
              )}

              {user.phone && (
                <div style={{ padding: "12px 16px", background: "#f9fafb", borderRadius: "8px", border: "1px solid #e5e7eb" }}>
                  <span style={{ color: "#6b7280", fontSize: "0.8rem", textTransform: "uppercase", fontWeight: 600 }}>
                    Phone Number
                  </span>
                  <p style={{ margin: "4px 0 0 0", color: "#111827", fontSize: "1rem", fontWeight: 600 }}>
                    {user.phone}
                  </p>
                </div>
              )}

              <div style={{ padding: "12px 16px", background: "#f9fafb", borderRadius: "8px", border: "1px solid #e5e7eb" }}>
                <span style={{ color: "#6b7280", fontSize: "0.8rem", textTransform: "uppercase", fontWeight: 600 }}>
                  Platform Role
                </span>
                <p style={{ margin: "4px 0 0 0", color: "#b13c4a", fontSize: "1rem", fontWeight: 700 }}>
                  HOST (Session Moderator)
                </p>
              </div>
            </div>

            <div style={{ borderTop: "1px solid #e5e7eb", paddingTop: "1.5rem" }}>
              <h3 style={{ color: "#111827", margin: "0 0 8px 0" }}>Sign Out</h3>
              <p style={{ color: "#4b5563", fontSize: "0.875rem", marginBottom: "1rem" }}>
                End your active host session on this device.
              </p>
              <button
                className="action-button secondary"
                onClick={handleLogout}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "10px 20px",
                  color: "#b91c1c",
                  borderColor: "#fca5a5",
                }}
              >
                <LogOut size={16} />
                Sign out of Host account
              </button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
