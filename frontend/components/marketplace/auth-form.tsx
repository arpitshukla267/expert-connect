"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, ShieldCheck } from "lucide-react";
import { api } from "@/lib/client";
import { User, roleHome } from "@/lib/domain";

type AuthResponse = User | { requireOtp: boolean; email: string; message?: string; testOtp?: string };

export function AuthForm({
  register = false,
  expert = false,
}: {
  register?: boolean;
  expert?: boolean;
}) {
  const [role, setRole] = useState(expert ? "EXPERT" : "CUSTOMER"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [info, setInfo] = useState("");
  const [ready, setReady] = useState(false);

  // OTP flow state
  const [otpStep, setOtpStep] = useState(false);
  const [otpEmail, setOtpEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => setReady(true), []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => c - 1), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleStartAuth = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setInfo("");
    const f = new FormData(e.currentTarget);
    const emailVal = (f.get("email") as string).trim().toLowerCase();
    try {
      const res = await api<AuthResponse>(register ? "auth/register" : "auth/login", {
        email: emailVal,
        password: f.get("password"),
        ...(register ? { name: f.get("name"), role } : {}),
      });

      if ("requireOtp" in res && res.requireOtp) {
        if (res.testOtp) {
          console.log(`[EMAIL OTP - TESTING MODE] Email: ${res.email || emailVal} | Code: ${res.testOtp}`);
        }
        setOtpEmail(res.email || emailVal);
        setOtpStep(true);
        setOtp("");
        setCooldown(60);
        setInfo(res.message || "A verification code has been sent to your email.");
      } else if ("role" in res) {
        // Direct login/register response
        window.location.assign(roleHome((res as User).role));
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setInfo("");
    try {
      const user = await api<User>(
        register ? "auth/register/verify-otp" : "auth/login/verify-otp",
        {
          email: otpEmail,
          otp: otp.trim(),
        },
      );
      window.location.assign(roleHome(user.role));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleResendOtp = async () => {
    if (cooldown > 0 || busy) return;
    setBusy(true);
    setError("");
    setInfo("");
    try {
      const res = await api<{ ok: boolean; message: string; testOtp?: string }>("auth/resend-otp", {
        email: otpEmail,
        purpose: register ? "SIGNUP" : "LOGIN",
      });
      if (res.testOtp) {
        console.log(`[EMAIL OTP - TESTING MODE] Email: ${otpEmail} | Code: ${res.testOtp}`);
      }
      setCooldown(60);
      setInfo(res.message || "A new verification code has been sent to your email.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-layout shell">
      <aside className="auth-story">
        <span className="eyebrow">GOOD CONVERSATIONS CHANGE THINGS.</span>
        <h1>
          Your next chapter
          <br />
          starts here.
        </h1>
        <p>A space for curious people and experienced minds to connect.</p>
        <div className="auth-benefits">
          {[
            "Find guidance that fits your goals",
            "Keep every session in one place",
            "Share your knowledge, on your terms",
          ].map((t) => (
            <span key={t}>
              <Check size={18} />
              {t}
            </span>
          ))}
        </div>
        <ShieldCheck size={38} />
      </aside>
      <section className="panel auth-panel">
        {!otpStep ? (
          <>
            <h2>{register ? "Make yourself at home." : "Welcome back."}</h2>
            <p className="muted">
              {register ? "Create your account to get started." : "Sign in to your personal space."}
            </p>
            <form className="stack-form" method="post" onSubmit={handleStartAuth}>
              {register && (
                <>
                  <fieldset className="role-choice">
                    <legend>I’m here to</legend>
                    {[
                      ["CUSTOMER", "Find an expert"],
                      ["EXPERT", "Be a consultant"],
                    ].map(([v, label]) => (
                      <label key={v} className={role === v ? "selected" : ""}>
                        <input
                          type="radio"
                          name="role"
                          checked={role === v}
                          onChange={() => setRole(v)}
                        />
                        {label}
                      </label>
                    ))}
                  </fieldset>
                  <label>
                    Full name
                    <input name="name" autoComplete="name" required minLength={2} maxLength={100} />
                  </label>
                </>
              )}
              <label>
                Email address
                <input name="email" type="email" autoComplete="email" required />
              </label>
              <label>
                Password
                <input
                  name="password"
                  type="password"
                  minLength={register ? 12 : 1}
                  maxLength={128}
                  autoComplete={register ? "new-password" : "current-password"}
                  required
                />
                {register && <small>Use at least 12 characters.</small>}
              </label>
              {error && (
                <p role="alert" className="form-error">
                  {error}
                </p>
              )}
              <button className="action-button" disabled={busy || !ready}>
                {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
                <ArrowRight size={17} />
              </button>
            </form>
          </>
        ) : (
          <>
            <h2>Enter verification code</h2>
            <p className="muted">
              We sent a 6-digit code to <b>{otpEmail}</b>.
            </p>
            <form className="stack-form" onSubmit={handleVerifyOtp}>
              <label>
                Verification code
                <input
                  name="otp"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  placeholder="123456"
                  autoComplete="one-time-code"
                  required
                  autoFocus
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                />
                <small>Code expires in 10 minutes.</small>
              </label>
              {info && (
                <p
                  role="status"
                  style={{
                    background: "rgba(16, 185, 129, 0.12)",
                    color: "#059669",
                    padding: "0.5rem 0.75rem",
                    borderRadius: "6px",
                    fontSize: "0.875rem",
                  }}
                >
                  {info}
                </p>
              )}
              {error && (
                <p role="alert" className="form-error">
                  {error}
                </p>
              )}
              <button className="action-button" disabled={busy || otp.length !== 6}>
                {busy ? "Please wait…" : register ? "Verify & create account" : "Verify & sign in"}
                <ArrowRight size={17} />
              </button>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginTop: "0.5rem",
                  fontSize: "0.875rem",
                }}
              >
                <button
                  type="button"
                  disabled={busy || cooldown > 0}
                  onClick={handleResendOtp}
                  style={{
                    background: "none",
                    border: "none",
                    color: cooldown > 0 ? "var(--muted, #64748b)" : "var(--primary, #2563eb)",
                    cursor: cooldown > 0 ? "not-allowed" : "pointer",
                    padding: 0,
                    textDecoration: "underline",
                    font: "inherit",
                  }}
                >
                  {cooldown > 0 ? `Resend code (${cooldown}s)` : "Resend code"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOtpStep(false);
                    setError("");
                    setInfo("");
                    setOtp("");
                  }}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--muted, #64748b)",
                    cursor: "pointer",
                    padding: 0,
                    font: "inherit",
                  }}
                >
                  Change email
                </button>
              </div>
            </form>
          </>
        )}
        <p className="auth-switch">
          {register ? "Already have an account?" : "New here?"}{" "}
          <Link href={register ? "/login" : "/register"}>
            {register ? "Sign in" : "Create an account"}
          </Link>
        </p>
        {!register && !otpStep && (
          <p className="quiet-note">
            Customers, consultants and platform admins use the same secure sign-in. Your account
            opens the right dashboard.
          </p>
        )}
      </section>
    </div>
  );
}
