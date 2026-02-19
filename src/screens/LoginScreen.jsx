// src/screens/LoginScreen.jsx
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { MdVisibility, MdVisibilityOff } from "react-icons/md";
import logo from "../assets/logo.png";
import BottomWave from "../components/BottomWave";

// Firebase & Auth Context
import { auth } from "../firebase";
import { signInWithEmailAndPassword } from "firebase/auth";
import { useAuth } from "../contexts/AuthContext";
import SupportModal from "../components/SupportModal";

const LoginScreen = () => {
  const [form, setForm] = useState({
    email: "",
    password: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [isSupportOpen, setIsSupportOpen] = useState(false);

  const navigate = useNavigate();
  const { signInAsGuest, deviceError } = useAuth();

  useEffect(() => {
    if (deviceError) {
      setError(deviceError);
    }
  }, [deviceError]);

  const handleChange = (e) => {
    setForm((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const validateForm = () => {
    if (!form.email || !form.password) {
      return "All fields are required.";
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(form.email)) {
      return "Please enter a valid email address.";
    }
    if (form.password.length < 6) {
      return "Password must be at least 6 characters.";
    }
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);

    try {
      await signInWithEmailAndPassword(auth, form.email, form.password);
      // Success → redirect to subjects (ProtectedRoute will handle it)
      navigate("/subjects");
    } catch (err) {
      console.error("Login error:", err.code, err.message);

      // Firebase-specific user-friendly messages
      switch (err.code) {
        case "auth/invalid-credential":
        case "auth/wrong-password":
          setError("Invalid email or password.");
          break;
        case "auth/user-not-found":
          setError("No account found with this email.");
          break;
        case "auth/user-disabled":
          setError("This account has been disabled. Contact support.");
          break;
        case "auth/too-many-requests":
          setError("Too many failed attempts. Try again later.");
          break;
        default:
          setError("Login failed. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGuestLogin = async () => {
    try {
      await signInAsGuest();
      navigate("/subjects");
    } catch (err) {
      setError("Failed to start free trial. Please try again.");
    }
  };

  return (
    <div className="min-h-screen bg-[#ca9833] flex flex-col relative overflow-hidden">
      <div className="flex-1 flex flex-col items-center pt-0 px-6 sm:px-8 z-10">
        {/* Logo */}
        <div className="w-full flex justify-left mb-6">
          <img
            src={logo}
            alt="Brains CSE Logo"
            className="w-34 h-34 sm:w-40 sm:h-40 object-contain"
            loading="lazy"
          />
        </div>

        {/* Title */}
        <h1 className="text-3xl sm:text-4xl font-black text-black tracking-tight text-center uppercase">
          Civil Service Exam
        </h1>
        <p className="text-black text-base sm:text-lg font-bold tracking-widest mt-1 mb-10">
          REVIEWER APP
        </p>

        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-sm sm:max-w-md space-y-5"
          noValidate
        >
          {error && (
            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-2xl text-sm text-center">
              {error}
            </div>
          )}

          {/* Email */}
          <input
            name="email"
            type="email"
            placeholder="Email"
            value={form.email}
            onChange={handleChange}
            autoComplete="email"
            className="w-full p-4 bg-white/90 border border-gray-300 rounded-2xl focus:border-[#ca9833] focus:ring-2 focus:ring-[#ca9833]/30 outline-none transition text-black placeholder:text-gray-500 shadow-sm"
            required
          />

          {/* Password */}
          <div className="relative">
            <input
              name="password"
              type={showPassword ? "text" : "password"}
              placeholder="Password"
              value={form.password}
              onChange={handleChange}
              autoComplete="current-password"
              className="w-full p-4 bg-white/90 border border-gray-300 rounded-2xl focus:border-[#ca9833] focus:ring-2 focus:ring-[#ca9833]/30 outline-none transition text-black placeholder:text-gray-500 shadow-sm"
              required
            />

            <button
              type="button"
              aria-label="Toggle password visibility"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-[#14532d] text-2xl hover:text-[#ca9833] transition"
            >
              {showPassword ? <MdVisibilityOff /> : <MdVisibility />}
            </button>
          </div>

          {/* Login Button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#14532d] text-white font-black py-4 rounded-full shadow-lg hover:bg-green-900 active:scale-95 transition disabled:opacity-60 disabled:cursor-not-allowed text-lg tracking-wide"
          >
            {loading ? "Logging in..." : "LOGIN"}
          </button>

          {/* Guest Mode - DISABLED FOR NOW */}
          <div className="pt-4 text-center flex flex-col items-center">
            <button
              type="button"
              onClick={() => navigate("/forgot-password")}
              className="text-white/90 font-bold text-sm mb-4 hover:underline"
            >
              Forgot password?
            </button>

            <button
              type="button"
              /* Original Active Logic: onClick={handleGuestLogin} */
              /* Original Active Style: className="px-8 bg-[#14532d] text-white font-black py-2.5 rounded-full shadow-lg hover:bg-green-900 active:scale-95 transition text-[13px] tracking-[0.15em] uppercase" */
              disabled={true}
              className="px-8 bg-gray-600 text-gray-300 font-black py-2.5 rounded-full shadow-lg cursor-not-allowed text-[11px] tracking-[0.1em] uppercase opacity-80"
            >
              Start Free Trial (Under Development)
            </button>
          </div>

          {/* Contact Admin - DISABLED FOR NOW */}
          <div className="flex justify-center pt-4 text-sm text-black">
            <span>Don't have an account?</span>
            <button
              type="button"
              /* Original Active Logic: onClick={() => setIsSupportOpen(true)} */
              /* Original Active Style: className="ml-2 font-bold underline hover:text-[#ca9833]" */
              disabled={true}
              className="ml-2 font-bold underline opacity-50 cursor-not-allowed italic"
            >
              Contact Admin (Under Development)
            </button>
          </div>
        </form>
      </div>

      <SupportModal 
        isOpen={isSupportOpen} 
        onClose={() => setIsSupportOpen(false)} 
      />

      {/* Signature Bottom Wave */}
      <BottomWave />
    </div>
  );
};

export default LoginScreen;