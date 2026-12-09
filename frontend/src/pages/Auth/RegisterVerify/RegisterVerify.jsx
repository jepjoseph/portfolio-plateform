import { createRef, useEffect, useMemo, useRef, useState } from "react";

import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";

import { AUTH_OPERATION, useAuth } from "../../../context/AuthContext.jsx";

import "./RegisterVerify.css";

/*
 * =========================================
 * OTP Configuration
 * =========================================
 */

const OTP_LENGTH = 6;

const OTP_PATTERN = /^\d{6}$/;

/*
 * =========================================
 * Expiration Helpers
 * =========================================
 */

function getExpirationTime(value) {
  if (!value) {
    return null;
  }

  const timestamp = new Date(value).getTime();

  return Number.isNaN(timestamp) ? null : timestamp;
}

function formatRemainingTime(remainingMilliseconds) {
  const totalSeconds = Math.max(0, Math.ceil(remainingMilliseconds / 1000));

  const minutes = Math.floor(totalSeconds / 60);

  const seconds = totalSeconds % 60;

  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/*
 * =========================================
 * Registration Verification Page
 * =========================================
 */

function RegisterVerify({ recovery = null } = {}) {
  const routeLocation = useLocation();
  const location = recovery ? {state: recovery.state} : routeLocation;

  const navigate = useNavigate();

  const { verifyRegistration, operation, clearError } = useAuth();

  const challengeId =
    typeof location.state?.challengeId === "string"
      ? location.state.challengeId.trim()
      : "";

  const maskedEmail =
    typeof location.state?.email === "string"
      ? location.state.email
      : "your email address";

  const accountEmail =
    typeof location.state?.accountEmail === "string"
      ? location.state.accountEmail.trim().toLowerCase()
      : "";

  const expirationTime = useMemo(
    () => getExpirationTime(location.state?.expiresAt),
    [location.state?.expiresAt],
  );

  const maximumAttempts = Number(location.state?.maximumAttempts) || 5;

  const [digits, setDigits] = useState(() => Array(OTP_LENGTH).fill(""));

  const [fieldError, setFieldError] = useState("");

  const [submissionError, setSubmissionError] = useState("");

  const [currentTime, setCurrentTime] = useState(Date.now());

  const inputRefs = useRef(
    Array.from(
      {
        length: OTP_LENGTH,
      },
      () => createRef(),
    ),
  );

  const isSubmitting = recovery ? recovery.busy : operation === AUTH_OPERATION.VERIFYING_REGISTRATION;

  const remainingMilliseconds = expirationTime
    ? expirationTime - currentTime
    : null;

  const isExpired =
    remainingMilliseconds !== null && remainingMilliseconds <= 0;

  const verificationCode = digits.join("");

  /*
   * =========================================
   * Page Title
   * =========================================
   */

  useEffect(() => {
    const previousTitle = document.title;

    document.title = "Verify Email | Portfolio Platform";

    return () => {
      document.title = previousTitle;
    };
  }, []);

  /*
   * =========================================
   * Countdown
   * =========================================
   */

  useEffect(() => {
    if (!expirationTime || isExpired) {
      return undefined;
    }

    const intervalId = window.setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [expirationTime, isExpired]);

  /*
   * =========================================
   * Initial Focus
   * =========================================
   */

  useEffect(() => {
    if (challengeId) {
      inputRefs.current[0]?.current?.focus();
    }
  }, [challengeId]);

  /*
   * =========================================
   * Digit Change
   * =========================================
   */

  function handleDigitChange(index, value) {
    const numericValue = String(value).replace(/\D/g, "").slice(-1);

    setDigits((currentDigits) => {
      const nextDigits = [...currentDigits];

      nextDigits[index] = numericValue;

      return nextDigits;
    });

    setFieldError("");
    setSubmissionError("");

    if (numericValue && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.current?.focus();
    }
  }

  /*
   * =========================================
   * Keyboard Navigation
   * =========================================
   */

  function handleDigitKeyDown(index, event) {
    if (event.key === "Backspace" && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.current?.focus();

      return;
    }

    if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();

      inputRefs.current[index - 1]?.current?.focus();
    }

    if (event.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      event.preventDefault();

      inputRefs.current[index + 1]?.current?.focus();
    }
  }

  /*
   * =========================================
   * Paste Complete OTP
   * =========================================
   */

  function handlePaste(event) {
    const pastedValue = event.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, OTP_LENGTH);

    if (!pastedValue) {
      return;
    }

    event.preventDefault();

    const nextDigits = Array(OTP_LENGTH).fill("");

    for (let index = 0; index < pastedValue.length; index += 1) {
      nextDigits[index] = pastedValue[index];
    }

    setDigits(nextDigits);

    setFieldError("");
    setSubmissionError("");

    const focusIndex = Math.min(pastedValue.length, OTP_LENGTH) - 1;

    inputRefs.current[Math.max(focusIndex, 0)]?.current?.focus();
  }

  /*
   * =========================================
   * Submit OTP
   * =========================================
   */

  async function handleSubmit(event) {
    event.preventDefault();

    if (isSubmitting || isExpired) {
      return;
    }

    clearError();

    setFieldError("");
    setSubmissionError("");

    if (!OTP_PATTERN.test(verificationCode)) {
      setFieldError("Enter the complete six-digit verification code.");

      const firstEmptyIndex = digits.findIndex((digit) => !digit);

      inputRefs.current[
        firstEmptyIndex >= 0 ? firstEmptyIndex : 0
      ]?.current?.focus();

      return;
    }

    try {
      const result = await (recovery ? recovery.submit : verifyRegistration)({
        challengeId,

        otp: verificationCode,
      });

      if (!result?.continuationToken) {
        throw new Error(
          "The server did not return a password-setup continuation token.",
        );
      }

      if (recovery) { recovery.advance(result); return; }
      navigate("/auth/set-password", {
        state: {
          challengeId: result.challengeId || challengeId,

          continuationToken: result.continuationToken,

          email: result.email || maskedEmail,

          accountEmail,

          expiresAt: result.expiresAt,
        },
      });
    } catch (error) {
      const otpErrors = error?.fieldErrors?.otp;

      if (Array.isArray(otpErrors) && otpErrors[0]) {
        setFieldError(otpErrors[0]);
      }

      setSubmissionError(
        error?.message || "The verification code could not be confirmed.",
      );

      setDigits(Array(OTP_LENGTH).fill(""));

      window.setTimeout(() => {
        inputRefs.current[0]?.current?.focus();
      }, 0);
    }
  }

  /*
   * The challenge exists in navigation state.
   * Direct access or page reload returns the
   * visitor to registration.
   */

  if (!challengeId) {
    return (
      <Navigate
        to={recovery ? "/auth/forgot-password" : "/auth/register"}
        replace
        state={{
          message: "Start by entering your email address.",
        }}
      />
    );
  }

  return (
    <section
      className="register-verify-page"
      aria-labelledby="register-verify-title"
    >
      <header className="register-verify-header">
        <span className="register-verify-eyebrow">Verify your email</span>

        <h2 id="register-verify-title">Check your email</h2>

        <p>
          Enter the six-digit code sent to <strong>{maskedEmail}</strong>.
        </p>
      </header>

      <div className="register-verify-summary">
        <div>
          <span>Code expires in</span>

          <strong className={isExpired ? "register-verify-expired" : ""}>
            {expirationTime
              ? formatRemainingTime(remainingMilliseconds)
              : "10:00"}
          </strong>
        </div>

        <div>
          <span>Maximum attempts</span>

          <strong>{maximumAttempts}</strong>
        </div>
      </div>

      {isExpired ? (
        <div className="register-verify-alert" role="alert">
          <span aria-hidden="true">!</span>

          <div>
            <strong>This code has expired</strong>

            <p>{recovery ? "Request a new verification code." : "Return to registration to request a new verification code."}</p>
          </div>
        </div>
      ) : null}

      {submissionError && !isExpired ? (
        <div className="register-verify-alert" role="alert">
          <span aria-hidden="true">!</span>

          <div>
            <strong>Verification unsuccessful</strong>

            <p>{submissionError}</p>
          </div>
        </div>
      ) : null}

      <form className="register-verify-form" onSubmit={handleSubmit} noValidate>
        <fieldset
          className="register-verify-code-fieldset"
          disabled={isSubmitting || isExpired}
        >
          <legend>Verification code</legend>

          <div
            className={[
              "register-verify-code-inputs",
              fieldError ? "register-verify-code-inputs--error" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            onPaste={handlePaste}
          >
            {digits.map((digit, index) => (
              <input
                key={index}
                ref={inputRefs.current[index]}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength="1"
                value={digit}
                onChange={(event) => {
                  handleDigitChange(index, event.target.value);
                }}
                onKeyDown={(event) => {
                  handleDigitKeyDown(index, event);
                }}
                autoComplete={index === 0 ? "one-time-code" : "off"}
                aria-label={`Verification code digit ${
                  index + 1
                } of ${OTP_LENGTH}`}
                aria-invalid={Boolean(fieldError)}
              />
            ))}
          </div>

          {fieldError ? (
            <span className="register-verify-field-error" role="alert">
              {fieldError}
            </span>
          ) : null}
        </fieldset>

        <button
          type="submit"
          className="register-verify-submit"
          disabled={isSubmitting || isExpired}
        >
          {isSubmitting ? (
            <>
              <span className="register-verify-spinner" aria-hidden="true" />
              Confirming code...
            </>
          ) : (
            <>
              {recovery ? "Verify reset code" : "Verify email"}
              <span aria-hidden="true">→</span>
            </>
          )}
        </button>
      </form>

      <div className="register-verify-help">
        <p>Need a new code?</p>

        {recovery ? <button className="register-submit-button" type="button" disabled={isSubmitting} onClick={recovery.restart}>Start again</button> : <Link to="/auth/register" replace>Return to registration</Link>}
      </div>
    </section>
  );
}

export default RegisterVerify;
