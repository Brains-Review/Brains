import React, { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import BottomWave from "../components/BottomWave";
import { MdCheckCircle } from "react-icons/md";
import logo from "../assets/logo.png";

// 1. Correct Modular Imports
import { auth } from "../firebase"; 
import { sendPasswordResetEmail } from "firebase/auth";

const ForgotPasswordScreen = () => {
  const [email, setEmail] = useState("");
  const [showSuccess, setShowSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const navigate = useNavigate();

  const isEmailValid = useMemo(() => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  }, [email]);

  // This handles the reset logic using the Modular SDK pattern
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!email.trim() || !isEmailValid) {
      setError("Please enter a valid email address.");
      return;
    }

    setSubmitting(true);

    try {
      // 2. Applying the sendPasswordResetEmail logic
      // We use 'auth' (imported from your config) and the trimmed email
      await sendPasswordResetEmail(auth, email.trim());
      
      console.log("Password reset email sent successfully!");
      setShowSuccess(true);
    } catch (err) {
      // 3. Structured Error Handling
      const errorCode = err.code;
      console.error(`Error [${errorCode}]: ${err.message}`);

      switch (errorCode) {
        case "auth/user-not-found":
          setError("No account found with this email address.");
          break;
        case "auth/too-many-requests":
          setError("Too many requests. Please try again later.");
          break;
        case "auth/invalid-email":
          setError("The email address is badly formatted.");
          break;
        default:
          setError("Failed to send reset email. Please check your connection.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#ca9833] flex flex-col relative overflow-hidden">
      <div className="flex-1 flex flex-col items-center pt-6 px-6 sm:px-8 z-10">
        <div className="w-full flex justify-left mb-6">
          <img src={logo} alt="Logo" className="w-34 h-34 sm:w-40 sm:h-40 object-contain" />
        </div>

        <h1 className="text-3xl sm:text-4xl font-black text-black tracking-tight text-center uppercase">
          Reset Password
        </h1>
        
        <p className="text-black text-sm sm:text-base text-center mt-10 mb-9 max-w-sm font-semibold leading-relaxed">
          Enter your email address and we'll send you an automated link to reset your password.
        </p>

        <form onSubmit={handleSubmit} className="w-full max-w-sm sm:max-w-md space-y-6" noValidate>
          {error && (
            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-2xl text-sm text-center font-bold">
              {error}
            </div>
          )}

          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full p-4 bg-white/90 border border-gray-300 rounded-2xl focus:border-[#ca9833] focus:ring-2 focus:ring-[#ca9833]/30 outline-none transition text-black placeholder:text-gray-500 shadow-sm font-bold"
          />

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-[#14532d] text-white font-black py-4 rounded-full shadow-lg hover:bg-green-900 active:scale-95 transition disabled:opacity-60 text-lg tracking-wide"
          >
            {submitting ? "Sending..." : "SEND RESET LINK"}
          </button>

          <div className="pt-4 text-center">
            <button
              type="button"
              onClick={() => navigate("/login")}
              className="text-white/90 font-bold text-sm hover:underline"
            >
              Back to Login
            </button>
          </div>
        </form>
      </div>

      {/* Success Modal */}
      {showSuccess && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-6">
          <div className="bg-[#ca9833] w-full max-w-sm rounded-3xl p-8 shadow-2xl relative border border-white/20">
            <div className="flex flex-col items-center text-center">
              <div className="bg-white/30 p-5 rounded-full mb-6 text-black">
                <MdCheckCircle className="text-6xl" />
              </div>
              <h2 className="text-2xl font-black text-black mb-3 uppercase">Email Sent!</h2>
              <p className="text-black text-base font-semibold mb-8 leading-relaxed">
                Check your inbox! We've sent a password reset link to <span className="underline">{email}</span>.
              </p>
              <button
                onClick={() => navigate("/login")}
                className="w-full bg-[#14532d] text-white font-bold py-4 rounded-full shadow-lg hover:bg-green-900 transition text-lg"
              >
                Back to Login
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