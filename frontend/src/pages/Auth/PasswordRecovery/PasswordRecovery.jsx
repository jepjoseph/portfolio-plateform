import { useState, useRef, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../../context/AuthContext.jsx";
import { passwordResetRequest, passwordResetResend, passwordResetVerify, passwordResetComplete } from "../../../services/Auth/authService.js";
import RegisterVerify from "../RegisterVerify/RegisterVerify.jsx";
import SetPassword from "../SetPassword/SetPassword.jsx";
import "../Register/Register.css";

export default function PasswordRecovery({ modal = false, onBusyChange, onReturnToSettings } = {}) {
  const { user, isAuthenticated, isInitializing, clearAuthentication } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [challenge, setChallenge] = useState(null);
  const [verified, setVerified] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(""); const [completed, setCompleted] = useState(false);
  const lock = useRef(false);
  const mounted = useRef(false);
  const generation = useRef(0);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; generation.current += 1; };
  }, []);
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    if (!challenge) { setRemaining(0); return; }
    const deadline = Date.now() + (challenge.resendAfterSeconds ?? 60) * 1000;
    const tick = () => setRemaining(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    tick(); const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [challenge]);
  async function run(work) {
    if (lock.current) throw new Error("A request is already in progress.");
    lock.current = true; setBusy(true); onBusyChange?.(true); setError("");
    const epoch = generation.current;
    try {
      const result = await work();
      if (!mounted.current || epoch !== generation.current) throw new Error("Recovery operation canceled.");
      return result;
    } finally {
      lock.current = false;
      if (mounted.current) { setBusy(false); onBusyChange?.(false); }
    }
  }
  function restart() { if (lock.current) return; generation.current += 1; setChallenge(null); setVerified(null); setEmail(""); setError(""); }
  async function request(event) {
    event.preventDefault();
    if (isInitializing || (modal && !isAuthenticated)) return;
    try {
      const result = await run(() => passwordResetRequest({email, authenticated: modal}));
      if (!result.challengeId) throw new Error("No verification challenge was returned.");
      setChallenge({...result, email: "your registered email address"});
    } catch (e) { if (mounted.current) setError(e.message || "Unable to request a code."); }
  }
  async function resend() {
    try {
      const result = await run(() => passwordResetResend({challengeId: challenge.challengeId, authenticated: modal}));
      if (!result.challengeId) throw new Error("No verification challenge was returned.");
      setChallenge({...result, email: challenge.email});
    } catch (e) { if (mounted.current) setError(e.message || "Unable to resend code."); }
  }
  function frame(content, step) { return modal ? <div className="settings-reset-flow"><ol className="settings-reset-progress" aria-label="Password reset progress">{["Request", "Verify", "New password"].map((label, index) => <li key={label} data-reached={index <= step} aria-current={index === step ? "step" : undefined}>{label}</li>)}</ol>{content}</div> : content; }
  if (completed) return frame(
    <section className="register-page" aria-labelledby="reset-success-title">
      <header className="register-page-header">
        <h2 id="reset-success-title">Password reset successful</h2>
        <p role="status">
          Your password has been updated successfully.
        </p>
        <p>
          {modal
            ? "Your current session has been securely replaced. Other sessions have been signed out."
            : "For your security, sign in again with your new password."}
        </p>
      </header>

      <button
        className="register-submit-button"
        type="button"
        onClick={() => {
          if (modal) {
            onReturnToSettings?.();
            return;
          }

          clearAuthentication();

          navigate("/auth/login", {
            replace: true,
            state: {
              message: "Password reset completed. Sign in again."
            }
          });
        }}
      >
        {modal ? "Return to Settings" : "Return to Login"}
      </button>
    </section>,
    2
  ); if (verified) return frame(<SetPassword recovery={{state: verified, busy, restart,
    submit: (data) => run(() => passwordResetComplete({...data, authenticated: modal})),
    advance: () => {
      if (!mounted.current) return;

      restart();

      if (!modal) {
        clearAuthentication();
      }

      setCompleted(true);
    }
  }} />, 2);
  if (challenge) return frame(<><RegisterVerify key={challenge.challengeId} recovery={{state: challenge, busy, restart,
    submit: (data) => run(() => passwordResetVerify({...data, authenticated: modal})),
    advance: (result) => { if (mounted.current) setVerified({...challenge, ...result}); }
  }} /><button type="button" disabled={busy || remaining > 0} onClick={resend}>{remaining > 0 ? `Resend code (${remaining}s)` : "Resend code"}</button>{error && <p role="alert">{error}</p>}</>, 1);
  return frame(<section className="register-page" aria-labelledby="reset-title">
    <header className="register-page-header"><h2 id="reset-title">Reset your password</h2><p>We will send a verification code if the account is eligible.</p></header>
    <form className="register-form" onSubmit={request}>
      {modal ? <p>Send a code to {user?.email || "your registered email"}.</p> : <div className="register-field"><label htmlFor="reset-email">Email address</label><div className="register-input-shell"><input id="reset-email" type="email" autoComplete="email" required maxLength={320} value={email} onChange={e => setEmail(e.target.value)} /></div></div>}
      {error && <p role="alert">{error}</p>}
      <button className="register-submit-button" disabled={busy || isInitializing || (modal && !isAuthenticated)} type="submit">{busy ? "Sending..." : "Send verification code"}</button>
    </form>{!modal && <Link to={isAuthenticated ? "/settings" : "/auth/login"}>Cancel</Link>}
  </section>, 0);
}
