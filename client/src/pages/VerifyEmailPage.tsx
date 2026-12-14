import { useEffect, useRef, useState } from "react";
import { useSearchParams, Link, useNavigate } from "react-router-dom";
import { CheckCircle2, XCircle, Loader2, ArrowRight, Mail } from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import api from "../services/api"; 

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const navigate = useNavigate();

  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState('');
  const [resendEmail, setResendEmail] = useState('');
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const attemptedTokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setErrorMessage("Link de verificação inválido ou incompleto. O token está faltando.");
      return;
    }

    if (attemptedTokenRef.current === token) return;
    attemptedTokenRef.current = token;

    let redirectTimer: ReturnType<typeof setTimeout> | undefined;

    api.post('/auth/verify-email', { token })
      .then(() => {
        setStatus('success');
        redirectTimer = setTimeout(() => navigate('/login'), 3000);
      })
      .catch((err: any) => {
        console.error("Erro na verificação do e-mail:", err);
        const msg = err.response?.data?.message || 'O token expirou ou é inválido.';
        setErrorMessage(Array.isArray(msg) ? msg[0] : msg);
        setStatus('error');
      });

    return () => {
      if (redirectTimer) clearTimeout(redirectTimer);
    };
  }, [token, navigate]);

  const handleResendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resendEmail.trim()) {
      toast.error("Informe seu e-mail.");
      return;
    }

    setResending(true);
    try {
      const { data } = await api.post('/auth/resend-verification', { email: resendEmail.trim() });
      toast.success(data?.message || "Se o e-mail existir, enviaremos um novo link.");
      setResent(true);
    } catch (err: any) {
      const msg = err?.response?.data?.message || "Erro ao reenviar link de verificação.";
      toast.error(Array.isArray(msg) ? msg[0] : msg);
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#020205] text-zinc-100 flex items-center justify-center p-4 relative overflow-hidden">
        
        {/* Background Aurora */}
        <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-[0.04] mix-blend-overlay"></div>
        <motion.div animate={{ opacity: [0.3, 0.5, 0.3], scale: [1, 1.1, 1] }} transition={{ duration: 10, repeat: Infinity }} className="absolute top-[-10%] left-[-10%] w-[60vw] h-[60vh] bg-violet-600/20 rounded-full blur-[120px] mix-blend-screen" />

        <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="relative z-10 w-full max-w-md bg-zinc-900/60 backdrop-blur-xl border border-white/10 p-8 rounded-2xl shadow-2xl text-center"
        >
            <div className="flex justify-center mb-6">
                {status === 'loading' && <div className="w-16 h-16 bg-zinc-800 rounded-full flex items-center justify-center"><Loader2 className="animate-spin text-zinc-400" size={32}/></div>}
                {status === 'success' && <div className="w-16 h-16 bg-green-500/20 rounded-full flex items-center justify-center text-green-400"><CheckCircle2 size={32}/></div>}
                {status === 'error' && <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center text-red-400"><XCircle size={32}/></div>}
            </div>
            
            {status === 'loading' && (
                <>
                    <h1 className="text-2xl font-bold text-white mb-2">Verificando...</h1>
                    <p className="text-zinc-400">Aguarde enquanto validamos seu link de segurança.</p>
                </>
            )}

            {status === 'success' && (
                <>
                    <h1 className="text-2xl font-bold text-white mb-2">E-mail Verificado!</h1>
                    <p className="text-zinc-400 mb-8">Sua conta foi ativada. Você será redirecionado para o login em breve.</p>
                    <Link to="/login" className="flex items-center justify-center gap-2 w-full bg-violet-600 hover:bg-violet-700 text-white font-bold py-3 rounded-xl transition-all shadow-lg shadow-violet-900/20">
                        Ir para o Login <ArrowRight size={18}/>
                    </Link>
                </>
            )}

            {status === 'error' && (
                <>
                    <h1 className="text-2xl font-bold text-white mb-2">Falha na Verificação</h1>
                    <p className="text-zinc-400 mb-6">{errorMessage}</p>
                    <form onSubmit={handleResendSubmit} className="space-y-3 mb-5 text-left">
                      <label className="text-xs font-bold text-zinc-400 uppercase block">Solicitar novo link</label>
                      <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-xl px-3 focus-within:border-violet-500 transition-colors">
                        <Mail size={16} className="text-zinc-500 shrink-0" />
                        <input
                          type="email"
                          required
                          value={resendEmail}
                          onChange={(e) => {
                            setResendEmail(e.target.value);
                            if (resent) setResent(false);
                          }}
                          placeholder="seu@email.com"
                          className="w-full bg-transparent border-none text-white p-2.5 text-sm outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={resending || resent}
                        className="w-full bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white font-bold py-2.5 rounded-xl text-sm transition-colors flex items-center justify-center gap-2"
                      >
                        {resending && <Loader2 size={16} className="animate-spin" />}
                        {resent ? "Link reenviado!" : "Reenviar link de verificação"}
                      </button>
                    </form>
                    <Link to="/login" className="flex items-center justify-center gap-2 w-full bg-zinc-800 hover:bg-zinc-700 text-white font-bold py-3 rounded-xl transition-colors">
                        Voltar para o Login
                    </Link>
                </>
            )}
        </motion.div>
    </div>
  );
}