// src/screens/LoginScreen.jsx
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import logo from "../assets/logo.png";
import BottomWave from "../components/BottomWave";

// Firebase & Auth Context
import { auth, authPersistenceReady } from "../firebase";
import { signInWithEmailAndPassword } from "firebase/auth";
import { useAuth } from "../contexts/AuthContext";

const ADMIN_EMAIL = "gernerjonmichael@gmail.com";

const LoginScreen = () => {
  const [form, setForm] = useState({
    email: "",
    password: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const [error, setError] = useState("");

  const navigate = useNavigate();
  const { signInAsGuest, deviceError, isAuthenticated, loading: authLoading } = useAuth();
  const displayError = deviceError || error;

  useEffect(() => {
    setError(deviceError ?? localStorage.getItem("deviceError") ?? "");
  }, [deviceError]);

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      navigate("/subjects", { replace: true });
    }
  }, [authLoading, isAuthenticated, navigate]);

  const handleChange = (e) => {
    setForm((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const validateForm = () => {
    const email = form.email.trim();

    if (!email || !form.password) {
      return "All fields are required.";
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return "Please enter a valid email address.";
    }
    if (form.password.length < 6) {
      return "Password must be at least 6 characters.";
    }
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading || guestLoading) return;
    setError("");
    localStorage.removeItem("deviceError");

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);

    try {
      localStorage.removeItem("isGuestMode");
      await authPersistenceReady;
      await signInWithEmailAndPassword(auth, form.email.trim(), form.password);
      // Success → redirect to subjects (ProtectedRoute will handle it)
      navigate("/subjects", { replace: true });
    } catch (err) {
      console.error("Login error:", err.code, err.message);

      // Firebase-specific user-friendly messages
      switch (err.code) {
        case "auth/invalid-credential":
        case "auth/wrong-password":
        case "auth/user-not-found":
          setError("Invalid email or password.");
          break;
        case "auth/user-disabled":
          setError("This account has been disabled. Contact admin.");
          break;
        case "auth/too-many-requests":
          setError("Too many failed attempts. Please try again later.");
          break;
        case "auth/network-request-failed":
          setError("Network error. Please check your internet connection.");
          break;
        case "auth/invalid-email":
          setError("Please enter a valid email address.");
          break;
        default:
          setError("Login failed. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGuestLogin = async () => {
    if (guestLoading || loading) return;

    setError("");
    setGuestLoading(true);
    try {
      await signInAsGuest();
      navigate("/subjects", { replace: true });
    } catch {
      setError("Failed to start free trial. Please try again.");
    } finally {
      setGuestLoading(false);
    }
  };

  const handleContactAdmin = () => {
    const subject = "New Account Request";
    const body = [
      "Hi Admin,",
      "",
      "I would like to request a new account for BRAINS App 2.",
      "",
      "My details:",
      `- Email: ${form.email.trim() || "[Your email here]"}`,
      "- Full name: [Your name here]",
      "- School / Organization: [Your school here]",
      "",
      "Thank you.",
    ].join("\n");

    const gmailComposeUrl = new URL("https://mail.google.com/mail/");
    gmailComposeUrl.searchParams.set("view", "cm");
    gmailComposeUrl.searchParams.set("fs", "1");
    gmailComposeUrl.searchParams.set("tf", "1");
    gmailComposeUrl.searchParams.set("to", ADMIN_EMAIL);
    gmailComposeUrl.searchParams.set("su", subject);
    gmailComposeUrl.searchParams.set("body", body);

    const opened = window.open(
      gmailComposeUrl.toString(),
      "_blank",
      "noopener,noreferrer"
    );

    if (!opened) {
      const mailtoUrl = `mailto:${ADMIN_EMAIL}?subject=${encodeURIComponent(
        subject
      )}&body=${encodeURIComponent(body)}`;
      window.location.href = mailtoUrl;
    }
  };

  return (
    <div className="min-h-screen min-h-[100dvh] bg-[#cc9933] flex flex-col relative overflow-x-hidden overflow-y-auto">
      <div className="flex-1 flex justify-center px-[clamp(1rem,4vw,2rem)] pt-[clamp(1rem,2.5vh,1.5rem)] pb-[clamp(1.25rem,3vh,2rem)] z-10">
        <div className="w-full max-w-[min(100%,27rem)] flex flex-col items-stretch gap-[clamp(0.9rem,2.2vh,1.4rem)]">
          {/* Logo */}
          <div className="w-full flex justify-start pb-[clamp(1.5rem,5.5vh,3.5rem)]">
            <img
              src={logo}
              alt="BRAINS App 2 Logo"
              className="w-[clamp(8.5rem,28vw,13rem)] h-auto max-w-full object-contain"
              loading="lazy"
            />
          </div>

          <div className="w-full bg-[linear-gradient(180deg,rgba(255,255,255,0.99)_0%,rgba(252,250,244,0.98)_100%)] border border-slate-200/70 rounded-[2.5rem] shadow-[0_24px_60px_rgba(0,0,0,0.16)] ring-1 ring-white/70 px-[clamp(1rem,3vw,1.5rem)] pt-[clamp(1.75rem,4vw,2.5rem)] pb-[clamp(1.1rem,3vw,1.5rem)] backdrop-blur-sm">
          {/* Title */}
          <h1 className="text-[clamp(1.45rem,4vw,2rem)] font-black font-heading text-black tracking-[-0.04em] text-center uppercase leading-none drop-shadow-[0_1px_0_rgba(255,255,255,0.55)]">
            BRAINS App 2
          </h1>
          <p className="text-black/90 text-[clamp(0.74rem,1.9vw,0.95rem)] font-bold font-body tracking-[0.28em] text-center mt-[clamp(0.45rem,1vw,0.625rem)] mb-[clamp(1.2rem,3.8vw,2rem)]">
            STUDENT APP
          </p>

          {/* Form */}
          <form
            onSubmit={handleSubmit}
            className="w-full space-y-[clamp(0.7rem,2vw,0.95rem)]"
            noValidate
          >
            {displayError && (
              <div
                role="alert"
                aria-live="assertive"
                className="bg-red-100 border border-red-400 text-red-700 px-[clamp(0.9rem,2.5vw,1rem)] py-[clamp(0.75rem,2vw,0.875rem)] rounded-2xl text-[clamp(0.85rem,2vw,0.95rem)] font-body text-center break-words leading-relaxed"
              >
                {displayError}
              </div>
            )}

            {/* Email */}
            <div className="relative">
              <label htmlFor="email" className="sr-only">
                Email
              </label>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-[clamp(1rem,2.5vw,1rem)] top-1/2 -translate-y-1/2 text-slate-400"
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M4 6H20C20.55 6 21 6.45 21 7V17C21 17.55 20.55 18 20 18H4C3.45 18 3 17.55 3 17V7C3 6.45 3.45 6 4 6Z"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M4.5 7.5L12 13.5L19.5 7.5"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <input
                id="email"
                name="email"
                type="email"
                placeholder="Email"
                value={form.email}
                onChange={handleChange}
                autoComplete="email"
                className="w-full min-h-[clamp(3.25rem,8vw,4rem)] pl-[clamp(3rem,7vw,3.25rem)] pr-[clamp(0.875rem,2.5vw,1rem)] bg-white border border-slate-300 rounded-2xl shadow-[0_2px_10px_rgba(0,0,0,0.08)] text-[clamp(0.95rem,2vw,1rem)] font-body placeholder:text-slate-500 caret-[#072b06] outline-none appearance-none transition duration-200 focus:bg-white focus:border-[#0f4a0d] focus:ring-4 focus:ring-[#0f4a0d]/10 focus:shadow-[0_6px_18px_rgba(0,0,0,0.10)]"
                required
              />
            </div>

            <div className="space-y-[clamp(0.125rem,0.35vw,0.25rem)]">
              {/* Password */}
              <div className="relative">
                <label htmlFor="password" className="sr-only">
                  Password
                </label>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-[clamp(1rem,2.5vw,1rem)] top-1/2 -translate-y-1/2 text-slate-400"
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      d="M7 11V8.5C7 5.46 9.46 3 12.5 3C15.54 3 18 5.46 18 8.5V11"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <rect
                      x="4"
                      y="11"
                      width="17"
                      height="10"
                      rx="2.5"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    />
                  </svg>
                </span>
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Password"
                  value={form.password}
                  onChange={handleChange}
                  autoComplete="current-password"
                  className="w-full min-h-[clamp(3.25rem,8vw,4rem)] pl-[clamp(3rem,7vw,3.25rem)] pr-[clamp(3.5rem,8vw,3.75rem)] bg-white border border-slate-300 rounded-2xl shadow-[0_2px_10px_rgba(0,0,0,0.08)] text-[clamp(0.95rem,2vw,1rem)] font-body placeholder:text-slate-500 caret-[#072b06] outline-none appearance-none transition duration-200 focus:bg-white focus:border-[#0f4a0d] focus:ring-4 focus:ring-[#0f4a0d]/10 focus:shadow-[0_6px_18px_rgba(0,0,0,0.10)]"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute right-[clamp(1rem,2.5vw,1rem)] top-1/2 -translate-y-1/2 inline-flex items-center justify-center text-black/65 transition-colors hover:text-black focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-black/5"
                >
                  {showPassword ? (
                    <svg
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      aria-hidden="true"
                    >
                      <path
                        d="M4 12C5.8 7.7 8.9 5 12 5C15.1 5 18.2 7.7 20 12"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <circle
                        cx="12"
                        cy="13"
                        r="3.1"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        fill="none"
                      />
                      <path
                        d="M3.5 20.5L20.5 3.5"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                    </svg>
                  ) : (
                    <svg
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      aria-hidden="true"
                    >
                      <path
                        d="M3.5 12C5.3 7.8 8.4 5 12 5C15.6 5 18.7 7.8 20.5 12"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <circle
                        cx="12"
                        cy="13"
                        r="3.2"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        fill="none"
                      />
                    </svg>
                  )}
                </button>
              </div>

              <div className="flex justify-end mb-[clamp(0.75rem,2vw,1rem)]">
                <button
                  type="button"
                  onClick={() =>
                    navigate("/forgot-password", {
                      state: { email: form.email.trim() },
                    })
                  }
                  className="text-black font-bold font-body text-[clamp(0.875rem,2vw,1rem)] underline decoration-black/40 decoration-1 underline-offset-4 transition-colors hover:text-[#072b06] active:opacity-70 active:scale-[0.98] touch-manipulation"
                >
                  Forgot password?
                </button>
              </div>
            </div>

            {/* Login Button */}
            <button
              type="submit"
              disabled={loading || guestLoading}
              className="w-full bg-gradient-to-b from-[#0a3b08] to-[#052004] text-white font-black font-body py-[clamp(0.7rem,1.7vw,0.875rem)] rounded-full shadow-[0_14px_24px_rgba(7,43,6,0.28)] ring-1 ring-black/5 hover:from-[#134b10] hover:to-[#072b06] hover:shadow-[0_16px_28px_rgba(7,43,6,0.34)] active:scale-[0.98] transition duration-200 disabled:opacity-60 disabled:cursor-not-allowed text-[clamp(0.95rem,2.2vw,1.125rem)] tracking-[0.12em]"
            >
              {loading ? "Logging in..." : "LOGIN"}
            </button>

            <div className="flex justify-center mt-[clamp(-0.25rem,-0.2vw,0rem)]">
              <button
                type="button"
                onClick={handleGuestLogin}
                disabled={loading || guestLoading}
                className="w-full bg-white text-[#072b06] font-black font-body py-[clamp(0.7rem,1.7vw,0.875rem)] rounded-full border-2 border-[#072b06] shadow-[0_10px_18px_rgba(7,43,6,0.12)] hover:bg-[#f4f8f4] hover:border-[#0f4a0d] active:scale-[0.98] transition duration-200 text-[clamp(0.95rem,2.2vw,1.125rem)] tracking-[0.12em] uppercase disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {guestLoading ? "Starting..." : "Start Free Trial"}
              </button>
            </div>

            {/* Contact Admin */}
            <div className="flex justify-center pt-[clamp(0.25rem,1vw,0.5rem)] text-[clamp(0.875rem,2vw,1rem)] text-black text-center flex-wrap gap-x-[clamp(0.375rem,1vw,0.5rem)] gap-y-[clamp(0.125rem,0.4vw,0.25rem)] leading-tight font-body">
              <span className="font-medium">Don't have an account?</span>
              <button
                type="button"
                onClick={handleContactAdmin}
                className="font-bold underline decoration-black/40 decoration-1 underline-offset-2 transition-colors hover:text-[#ca9833] active:opacity-70 active:scale-[0.98] touch-manipulation whitespace-nowrap font-body"
              >
                Contact Admin
              </button>
            </div>
          </form>
          </div>
        </div>
      </div>

      {/* Signature Bottom Wave */}
      <BottomWave />
    </div>
  );
};

export default LoginScreen;
