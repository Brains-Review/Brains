import React, { useState } from 'react';
import { X, Send, MessageSquare, CheckCircle2, Mail } from 'lucide-react';

const ADMIN_EMAIL = "gernerjonmichael@gmail.com";

const SupportModal = ({ isOpen, onClose }) => {
  const [formData, setFormData] = useState({
    subject: 'Account Access / Device Reset',
    message: ''
  });
  const [isSending, setIsSending] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    setIsSending(true);
    
    // Construct the mailto link
    const mailtoLink = `mailto:${ADMIN_EMAIL}?subject=${encodeURIComponent(formData.subject)}&body=${encodeURIComponent(formData.message)}`;
    
    // Try to open the email client in a new window/tab for better PWA compatibility
    window.open(mailtoLink, '_blank');
    
    // Show success state
    setTimeout(() => {
      setIsSending(false);
      setShowSuccess(true);
    }, 800);
  };

  const handleClose = () => {
    setShowSuccess(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-md rounded-[2.5rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="bg-[#ca9833] p-6 flex justify-between items-center">
          <div className="flex items-center gap-3 text-[#072b06]">
            {showSuccess ? <CheckCircle2 size={24} strokeWidth={3} /> : <MessageSquare size={24} strokeWidth={3} />}
            <h2 className="font-black uppercase tracking-widest text-sm">
              {showSuccess ? "Email App Opened" : "Contact Support"}
            </h2>
          </div>
          <button onClick={handleClose} className="p-2 hover:bg-black/5 rounded-full transition-colors">
            <X size={20} className="text-[#072b06]" strokeWidth={3} />
          </button>
        </div>

        {/* Content */}
        {showSuccess ? (
          <div className="p-10 text-center space-y-6">
            <div className="flex justify-center">
              <div className="bg-[#ca9833]/20 p-6 rounded-full">
                <Mail size={48} className="text-[#ca9833]" strokeWidth={2.5} />
              </div>
            </div>
            
            <div className="space-y-2">
              <h3 className="text-xl font-black text-[#072b06] uppercase">Draft Created!</h3>
              <p className="text-[#072b06]/70 font-medium leading-relaxed">
                We've opened your email app with a pre-filled message.<br/>
                <span className="font-black text-[#ca9833]">Please click "Send"</span> in your email app to finish.
              </p>
              <div className="mt-4 pt-4 border-t border-gray-300">
                <p className="text-[10px] text-[#072b06]/55 font-black uppercase mb-1">Send to manually if needed:</p>
                <code className="bg-[#FAF9F6] px-3 py-1.5 rounded-lg text-[#072b06] font-bold text-xs border border-gray-300">
                  {ADMIN_EMAIL}
                </code>
              </div>
            </div>

            <button
              onClick={handleClose}
              className="w-full bg-[#072b06] text-white font-black py-4 rounded-full hover:bg-[#203b05] active:scale-95 transition-all"
            >
              GOT IT
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-8 space-y-6">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-tighter text-[#072b06]/55 mb-2 ml-1">
                What do you need help with?
              </label>
              <select 
                className="w-full p-4 bg-[#FAF9F6] border border-gray-300 rounded-2xl outline-none focus:border-[#ca9833] text-sm font-bold"
                value={formData.subject}
                onChange={(e) => setFormData({...formData, subject: e.target.value})}
              >
                <option>Account Access / Device Reset</option>
                <option>Subscription Inquiry</option>
                <option>Technical Issue</option>
                <option>Other</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-black uppercase tracking-tighter text-[#072b06]/55 mb-2 ml-1">
                Your Message
              </label>
              <textarea 
                required
                rows="4"
                placeholder="Tell us more..."
                className="w-full p-4 bg-[#FAF9F6] border border-gray-300 rounded-2xl outline-none focus:border-[#ca9833] text-sm font-medium resize-none"
                value={formData.message}
                onChange={(e) => setFormData({...formData, message: e.target.value})}
              />
            </div>

            <button
              type="submit"
              disabled={isSending}
              className="w-full bg-[#072b06] text-white font-black py-4 rounded-full flex items-center justify-center gap-3 hover:bg-[#203b05] active:scale-95 transition-all disabled:opacity-50"
            >
              {isSending ? "Opening Mail..." : "OPEN EMAIL CLIENT"}
              <Send size={18} />
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default SupportModal;
