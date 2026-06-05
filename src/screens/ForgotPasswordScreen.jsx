import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import BottomWave from "../components/BottomWave";
import { MdCheckCircle } from "react-icons/md";
import logo from "../assets/logo.png";

import { auth } from "../firebase";
import { sendPasswordResetEmail } from "firebase/auth";

const REDIRECT_TOTAL_SECONDS = 3;

const ForgotPasswordScreen = () => {
  const [email, setEmail] = useState("");
  const [showSuccess, setShowSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [redirectSeconds, setRedirectSeconds] = useState(0);

  const location = useLocation();
  const navigate = useNavigate();
  const successTimerRef = useRef(null);
  const redirectTimerRef = useRef(null);
  const cooldownTimerRef = useRef(null);

  useEffect(() => {
    const prefilledEmail = location.state?.email?.trim();
    if (prefilledEmail) {
      setEmail(prefilledEmail);
    }
  }, [location.state]);

  useEffect(() => {
    auth.useDeviceLanguage();
  }, []);

  useEffect(() => {
    return () => {
      if (successTimerRef.current) {
        clearTimeout(successTimerRef.current);
        successTimerRef.current = null;
      }
      if (redirectTimerRef.current) {
        clearInterval(redirectTimerRef.current);
        redirectTimerRef.current = null;
      }
      if (cooldownTimerRef.current) {
        clearInterval(cooldownTimerRef.current);
        cooldownTimerRef.current = null;
      }
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (cooldownSeconds > 0) {
      setError(`Please wait ${cooldownSeconds}s before sending another reset email.`);
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!normalizedEmail || !emailRegex.test(normalizedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    setSubmitting(true);

    try {
      await sendPasswordResetEmail(auth, normalizedEmail, {
        url: `${window.location.origin}/login?reset=1`,
        handleCodeInApp: false,
      });

      setShowSuccess(true);
      setRedirectSeconds(3);

      if (cooldownTimerRef.current) {
        clearInterval(cooldownTimerRef.current);
      }

      setCooldownSeconds(30);
      cooldownTimerRef.current = setInterval(() => {
        setCooldownSeconds((secondsLeft) => {
          if (secondsLeft <= 1) {
            if (cooldownTimerRef.current) {
              clearInterval(cooldownTimerRef.current);
              cooldownTimerRef.current = null;
            }
            return 0;
          }

          return secondsLeft - 1;
        });
      }, 1000);

      if (successTimerRef.current) {
        clearTimeout(successTimerRef.current);
      }

      successTimerRef.current = setTimeout(() => {
        navigate("/login", { replace: true });
      }, 3000);

      if (redirectTimerRef.current) {
        clearInterval(redirectTimerRef.current);
      }

      redirectTimerRef.current = setInterval(() => {
        setRedirectSeconds((secondsLeft) => {
          if (secondsLeft <= 1) {
            if (redirectTimerRef.current) {
              clearInterval(redirectTimerRef.current);
              redirectTimerRef.current = null;
            }
            return 0;
          }

          return secondsLeft - 1;
        });
      }, 1000);
    } catch (err) {
      const errorCode = err.code;
      console.error(`Error [${errorCode}]: ${err.message}`);

      switch (errorCode) {
        case "auth/too-many-requests":
          setError("Too many requests. Please try again later.");
          break;
        case "auth/invalid-email":
          setError("The email address is badly formatted.");
          break;
        case "auth/unauthorized-continue-uri":
          setError("Reset link configuration is not authorized for this app.");
          break;
        case "auth/network-request-failed":
          setError("Network error. Check your connection and try again.");
          break;
        default:
          setError("Failed to send reset email. Please check your connection.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailChange = (e) => {
    setEmail(e.target.value);
    if (error) {
      setError("");
    }
  };

  const handleReturnToLogin = () => {
    if (successTimerRef.current) {
      clearTimeout(successTimerRef.current);
      successTimerRef.current = null;
    }

    if (redirectTimerRef.current) {
      clearInterval(redirectTimerRef.current);
      redirectTimerRef.current = null;
    }

    if (cooldownTimerRef.current) {
      clearInterval(cooldownTimerRef.current);
      cooldownTimerRef.current = null;
    }

    navigate("/login", { replace: true });
  };

  const handleStayHere = () => {
    if (successTimerRef.current) {
      clearTimeout(successTimerRef.current);
      successTimerRef.current = null;
    }

    if (redirectTimerRef.current) {
      clearInterval(redirectTimerRef.current);
      redirectTimerRef.current = null;
    }

    setRedirectSeconds(0);
  };

  const redirectProgress = Math.max(
    0,
    Math.min(1, (REDIRECT_TOTAL_SECONDS - redirectSeconds) / REDIRECT_TOTAL_SECONDS)
  );
  const ringRadius = 24;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - redirectProgress);

  return (
    <div className="min-h-screen min-h-[100dvh] bg-[#cc9933] flex flex-col relative overflow-hidden">
      <div className="flex-1 flex flex-col items-center px-4 sm:px-6 md:px-8 lg:px-10 pt-0 pb-8 sm:pb-10 md:pb-12 z-10">
        <div className="w-full flex justify-start -mt-4 mb-5 sm:mb-6 md:mb-7">
          <img
            src={logo}
            alt="Logo"
            className="w-36 h-36 sm:w-40 sm:h-40 object-contain"
          />
        </div>

        <div className="w-full max-w-sm sm:max-w-md flex flex-col items-center text-center">
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-black font-heading text-black tracking-normal text-center uppercase leading-tight">
            Reset Password
          </h1>

          <p className="text-black text-sm sm:text-base font-semibold mt-3 sm:mt-4 mb-8 sm:mb-10 text-center max-w-md leading-relaxed">
            Enter your email address and we'll send you an automated link to reset your password.
          </p>

          <form
            onSubmit={handleSubmit}
            className="w-full space-y-4 sm:space-y-5"
            noValidate
          >
            {error && (
              <div
                role="alert"
                aria-live="assertive"
                className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-2xl text-sm text-center break-words font-bold"
              >
                {error}
              </div>
            )}

            <input
              type="email"
              placeholder="Email"
              value={email}
              onChange={handleEmailChange}
              autoComplete="email"
              required
              className="w-full p-3.5 sm:p-4 bg-white/95 border border-gray-300 rounded-2xl shadow-sm text-black placeholder:text-gray-500/90 caret-[#072b06] outline-none appearance-none transition duration-200 focus:bg-white focus:border-[#ca9833] focus:ring-4 focus:ring-[#ca9833]/20 focus:shadow-md"
            />

            <button
              type="submit"
              disabled={submitting || cooldownSeconds > 0}
              className="w-full bg-[#072b06] text-white font-black py-3.5 sm:py-4 rounded-full shadow-lg hover:bg-[#203b05] active:scale-95 transition duration-200 disabled:opacity-60 disabled:cursor-not-allowed text-base sm:text-lg tracking-wide uppercase mt-2 sm:mt-3"
            >
              {submitting
                ? "Sending..."
                : cooldownSeconds > 0
                  ? (
                    <span>
                      Resend in <span className="font-mono">{cooldownSeconds}s</span>
                    </span>
                  )
                  : "SEND RESET LINK"}
            </button>

            <div className="pt-6 sm:pt-8 text-center">
              <button
                type="button"
                onClick={() => navigate("/login", { replace: true })}
                className="text-black/90 font-bold text-base sm:text-lg underline decoration-black/40 decoration-1 underline-offset-4 transition-colors hover:text-black active:opacity-70 active:scale-[0.98] touch-manipulation"
              >
                Back to Login
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Success Modal */}
      {showSuccess && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-success-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 sm:p-6"
        >
          <div className="bg-[#cc9933] w-full max-w-xs sm:max-w-sm rounded-3xl p-6 sm:p-8 shadow-2xl relative border border-white/20">
            <div className="flex flex-col items-center text-center">
              <div className="relative mb-5 sm:mb-6">
                <svg
                  viewBox="0 0 64 64"
                  className="h-16 w-16 sm:h-20 sm:w-20 -rotate-90 drop-shadow-sm"
                  aria-hidden="true"
                >
                  <circle
                    cx="32"
                    cy="32"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.35)"
                    strokeWidth="5"
                  />
                  <circle
                    cx="32"
                    cy="32"
                    r={ringRadius}
                    fill="none"
                    stroke="#072b06"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    style={{ transition: "stroke-dashoffset 1s linear" }}
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <MdCheckCircle className="text-4xl text-black" />
                </div>
              </div>
              <h2
                id="reset-success-title"
                className="text-xl sm:text-2xl font-black font-heading text-black mb-3 uppercase leading-tight"
              >
                Email Sent!
              </h2>
              <p className="text-black text-sm sm:text-base font-semibold mb-7 leading-relaxed">
                If an account exists for <span className="underline">{email.trim()}</span>, we've sent a password reset link.
              </p>
              <div className="mb-6 flex flex-col items-center gap-2">
                <p className="text-black/80 text-sm font-black uppercase tracking-[0.2em]">
                  {redirectSeconds > 0
                    ? (
                      <span>
                        Redirecting in <span className="font-mono">{redirectSeconds}s</span>
                      </span>
                    )
                    : "Redirect paused"}
                </p>
                {redirectSeconds > 0 && (
                  <p className="text-black/70 text-xs font-semibold">
                    The ring fills as the redirect gets closer.
                  </p>
                )}
              </div>
              <button
                onClick={handleReturnToLogin}
                className="w-full bg-[#072b06] text-white font-black py-3.5 sm:py-4 rounded-full shadow-lg hover:bg-[#203b05] active:scale-95 transition duration-200 text-base sm:text-lg"
              >
                Return to Login
              </button>
              <button
                type="button"
                onClick={handleStayHere}
                className="mt-3 text-black/80 font-black text-xs uppercase tracking-[0.2em] hover:text-black transition"
              >
                Stay here
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomWave />
    </div>
  );
};

export default ForgotPasswordScreen;
