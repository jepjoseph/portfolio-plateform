import { useState, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../../context/AuthContext.jsx";
import { passwordResetRequest, passwordResetResend, passwordResetVerify, passwordResetComplete } from "../../../services/Auth/authService.js";
import RegisterVerify from "../RegisterVerify/RegisterVerify.jsx";
import SetPassword from "../SetPassword/SetPassword.jsx";
import "../Register/Register.css";

export default function PasswordRecovery({ modal = false, onBusyChange } = {}) {
  const { user, isAuthenticated, clearAuthentication } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [challenge, setChallenge] = useState(null);
  const [verified, setVerified] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  async function run(work) {
    if (lock.current) throw new Error("A request is already in progress.");
    lock.current = true; setBusy(true); onBusyChange?.(true); setError("");
    try { return await work(); } finally { lock.current = false; setBusy(false); onBusyChange?.(false); }
  }
  function restart() { setChallenge(null); setVerified(null); setError(""); }
  async function request(event) {
    event.preventDefault();
    try {
      const result = await run(() => passwordResetRequest({email, authenticated: modal || isAuthenticated}));
      if (!result.challengeId) throw new Error("No verification challenge was returned.");
      setChallenge({...result, email: "your registered email address"});
    } catch (e) { setError(e.message || "Unable to request a code."); }
  }
  async function resend() {
    try {
      const result = await run(() => passwordResetResend({challengeId: challenge.challengeId}));
      if (!result.challengeId) throw new Error("No verification challenge was returned.");
      setChallenge({...result, email: challenge.email});
    } catch (e) { setError(e.message || "Unable to resend code."); }
  }
  function frame(content, step) { return modal ? <div className="settings-reset-flow"><ol className="settings-reset-progress" aria-label="Password reset progress">{["Request", "Verify", "New password"].map((label, index) => <li key={label} data-reached={index <= step} aria-current={index === step ? "step" : undefined}>{label}</li>)}</ol>{content}</div> : content; }
  if (verified) return frame(<SetPassword recovery={{state: verified, busy, restart,
    submit: (data) => run(() => passwordResetComplete(data)),
    advance: () => { restart(); clearAuthentication(); navigate("/auth/login", {replace: true, state: {message: "Password reset completed. Sign in again."}}); }
  }} />, 2);
  if (challenge) return frame(<><RegisterVerify key={challenge.challengeId} recovery={{state: challenge, busy, restart,
    submit: (data) => run(() => passwordResetVerify(data)),
    advance: (result) => setVerified({...challenge, ...result})
  }} /><button type="button" disabled={busy} onClick={resend}>Resend code</button>{error && <p role="alert">{error}</p>}</>, 1);
  return frame(<section className="register-page" aria-labelledby="reset-title">
    <header className="register-page-header"><h2 id="reset-title">Reset your password</h2><p>We will send a verification code if the account is eligible.</p></header>
    <form className="register-form" onSubmit={request}>
      {(modal || isAuthenticated) ? <p>Send a code to {user?.email || "your registered email"}.</p> : <div className="register-field"><label htmlFor="reset-email">Email address</label><div className="register-input-shell"><input id="reset-email" type="email" autoComplete="email" required maxLength={320} value={email} onChange={e => setEmail(e.target.value)} /></div></div>}
      {error && <p role="alert">{error}</p>}
      <button className="register-submit-button" disabled={busy} type="submit">{busy ? "Sending..." : "Send verification code"}</button>
    </form>{!modal && <Link to={isAuthenticated ? "/settings" : "/auth/login"}>Cancel</Link>}
  </section>, 0);
}
