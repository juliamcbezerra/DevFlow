import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Compass, Home } from 'lucide-react';

export default function NotFoundPage() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-[#020205] text-zinc-100 flex items-center justify-center p-6 relative overflow-hidden">
      <div className="absolute top-[-15%] left-[-10%] w-[50vw] h-[50vh] bg-violet-600/15 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-15%] right-[-10%] w-[50vw] h-[50vh] bg-blue-600/10 rounded-full blur-[120px] pointer-events-none" />

      <div className="relative z-10 max-w-md w-full bg-zinc-900/60 backdrop-blur-xl border border-zinc-800 rounded-2xl p-8 text-center shadow-2xl">
        <div className="w-16 h-16 rounded-2xl bg-violet-500/10 border border-violet-500/20 text-violet-400 flex items-center justify-center mx-auto mb-5">
          <Compass size={32} />
        </div>

        <p className="text-xs font-mono uppercase tracking-widest text-violet-400 mb-1">Erro 404</p>
        <h1 className="text-3xl font-bold text-white mb-2">Página não encontrada</h1>
        <p className="text-sm text-zinc-400 mb-8 leading-relaxed">
          O endereço acessado não existe ou foi movido. Verifique a URL ou retorne para o feed.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-sm font-bold transition-colors border border-zinc-700"
          >
            <ArrowLeft size={16} />
            Voltar
          </button>
          <Link
            to="/feed"
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-bold transition-colors"
          >
            <Home size={16} />
            Ir para o Feed
          </Link>
        </div>
      </div>
    </div>
  );
}
