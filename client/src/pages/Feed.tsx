import { useState, useEffect, useRef } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import { AppShell } from "../components/layout/AppShell";
import { Sidebar } from "../components/layout/Sidebar";
import { Terminal, Hash, UserPlus, Sparkles } from "lucide-react";
import api from "../services/api";
import { userService } from "../services/userService";
import { PostCard } from "../components/feed/PostCard";
import { Avatar } from "../components/ui/Avatar";

const widgetCardClass = "bg-zinc-900/60 backdrop-blur-md border border-zinc-800/80 rounded-2xl overflow-hidden shadow-sm";

export default function FeedPage() {
  // ... (useSearchParams, navigate, states mantidos iguais) ...
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const activeTab = searchParams.get('type') || 'foryou';

  const [posts, setPosts] = useState<any[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [trendingTags, setTrendingTags] = useState<any[]>([]);
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [copiedPostId, setCopiedPostId] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadFeed() {
        setIsLoading(true);
        setNextCursor(null);
        try {
            const res = await api.get(`/social/posts?type=${activeTab}`);
            if (!cancelled) {
              setPosts(res.data);
              setNextCursor(res.headers['x-next-cursor'] || null);
            }
        } catch (error) {
            if (!cancelled) console.error(error);
        } finally {
            if (!cancelled) setIsLoading(false);
        }
    }
    loadFeed();
    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  const handleLoadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await api.get(`/social/posts?type=${activeTab}&cursor=${encodeURIComponent(nextCursor)}`);
      setPosts(prev => {
        const seen = new Set(prev.map(p => p.id));
        const incoming = (res.data || []).filter((p: any) => !seen.has(p.id));
        return [...prev, ...incoming];
      });
      setNextCursor(res.headers['x-next-cursor'] || null);
    } catch (error) {
      console.error(error);
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    api.get('/social/tags/trending').then(res => { if (!cancelled) setTrendingTags(res.data); }).catch(() => {});
    api.get('/social/users/suggestions').then(res => { if (!cancelled) setSuggestions(res.data); }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // ... (funções votePost e handleFollow mantidas iguais) ...
  const votePost = async (e: React.MouseEvent, postId: string, intent: number) => {
      e.stopPropagation();
      const target = posts.find(p => p.id === postId);
      if (!target) return;

      const previousUserVote = target.userVote || 0;
      const previousVotes = target._count?.votes || 0;

      setPosts(prev => prev.map(p => {
         if (p.id !== postId) return p;
         const currentVote = p.userVote || 0;
         const newVote = currentVote === intent ? 0 : intent;
         const scoreDelta = currentVote === intent ? -intent : (currentVote === 0 ? intent : intent * 2);
         return { ...p, userVote: newVote, _count: { ...p._count, votes: p._count.votes + scoreDelta } };
      }));

      try {
        await api.post('/social/vote', { postId, value: intent });
      } catch (error) {
        console.error("Erro ao votar no post:", error);
        setPosts(prev => prev.map(p => (
          p.id === postId
            ? { ...p, userVote: previousUserVote, _count: { ...p._count, votes: previousVotes } }
            : p
        )));
      }
  };

  const handleFollow = async (username: string) => {
      try {
          await userService.toggleFollow(username);
          setSuggestions(prev => prev.filter(u => u.username !== username));
      } catch (error) { console.error(error); }
  };

  const handleSharePost = async (e: React.MouseEvent, postId: string) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/post/${postId}`);
      setCopiedPostId(postId);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedPostId(null), 2000);
    } catch (error) {
      console.error("Erro ao copiar link:", error);
    }
  };

  // --- 2. FUNÇÕES: Remover/Editar post na lista visualmente ---
  const handleDeletePost = (postId: string) => {
      setPosts(prev => prev.filter(p => p.id !== postId));
  };

  const handleEditPost = (updated: { id: string; content: string }) => {
      setPosts(prev => prev.map(p => p.id === updated.id ? { ...p, content: updated.content } : p));
  };

  return (
    <AppShell>
      <Sidebar />

      <div className="flex-1 min-w-0 max-w-[800px] space-y-6 pb-20"> 
        
        {/* Header (Mantido igual) */}
        <div className="flex items-center gap-3 mb-2 px-2">
            {activeTab === 'foryou' && <div className="p-1.5 bg-orange-500/10 rounded-lg"><Sparkles size={18} className="text-orange-500"/></div>}
            {activeTab === 'following' && <div className="p-1.5 bg-violet-500/10 rounded-lg"><UserPlus size={18} className="text-violet-500"/></div>}
            <div>
                <h2 className="text-xl font-bold text-white tracking-tight leading-none">
                    {activeTab === 'foryou' ? 'Para Você' : 'Seguindo'}
                </h2>
                <p className="text-xs text-zinc-500 font-medium mt-0.5">
                    {activeTab === 'foryou' ? 'Destaques da comunidade' : 'Posts de quem você acompanha'}
                </p>
            </div>
        </div>

        {/* Lista */}
        {isLoading ? (
            <div className="space-y-4">{[1,2,3].map(i => <div key={i} className="h-40 bg-zinc-900/40 rounded-2xl animate-pulse border border-zinc-800/50"></div>)}</div>
        ) : (
            <div className="space-y-6">
                {posts.map((post) => (
                    <PostCard
                      key={post.id}
                      post={post}
                      showProject={true}
                      copied={copiedPostId === post.id}
                      onVote={votePost}
                      onShare={handleSharePost}
                      onDeleteSuccess={handleDeletePost}
                      onEditSuccess={handleEditPost}
                    />
                ))}
                {posts.length === 0 && (
                    <div className="text-center py-16 flex flex-col items-center">
                        <div className="bg-zinc-900/80 p-4 rounded-full mb-4 ring-1 ring-zinc-800"><Terminal size={32} className="text-zinc-500" /></div>
                        <h3 className="text-zinc-300 font-bold text-lg mb-1">O feed está silencioso...</h3>
                        <p className="text-zinc-500 text-sm max-w-xs">{activeTab === 'following' ? "Você ainda não segue ninguém." : "Entre em comunidades para ver conteúdo!"}</p>
                    </div>
                )}
                {nextCursor && (
                    <div className="flex justify-center pt-2">
                      <button
                        type="button"
                        onClick={handleLoadMore}
                        disabled={loadingMore}
                        className="px-6 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 border border-zinc-800 text-sm font-bold text-zinc-200 transition-colors"
                      >
                        {loadingMore ? "Carregando..." : "Carregar mais"}
                      </button>
                    </div>
                )}
            </div>
        )}
      </div>

      {/* Widgets Laterais (Mantidos) */}
      <aside className="hidden xl:block w-[320px] shrink-0 sticky top-24 h-fit space-y-6">
          <div className={widgetCardClass + " p-5"}>
            <h3 className="font-bold text-white mb-4 text-sm flex items-center gap-2 uppercase tracking-wider border-b border-zinc-800 pb-2"><Hash size={16} className="text-orange-500"/> Trending Topics</h3>
            <div className="flex flex-wrap gap-2">
              {trendingTags.length > 0 ? trendingTags.map((t: any) => (
                <span key={t.tag} className="px-3 py-1.5 bg-zinc-800/40 hover:bg-zinc-800/80 border border-zinc-700/40 rounded-lg text-xs text-zinc-300 hover:text-white cursor-pointer transition-colors backdrop-blur-sm">#{t.tag}</span>
              )) : <p className="text-xs text-zinc-500">Sem tendências.</p>}
            </div>
          </div>
          <div className={widgetCardClass + " p-5"}>
            <h3 className="font-bold text-white mb-4 text-sm flex items-center gap-2 uppercase tracking-wider border-b border-zinc-800 pb-2"><UserPlus size={16} className="text-violet-500"/> Para Seguir</h3>
            <div className="space-y-4">
               {suggestions.length > 0 ? suggestions.map((u: any) => (
                   <div key={u.id} className="flex justify-between items-center group">
                       <Link to={`/profile/${u.username}`} className="flex items-center gap-3 flex-1 min-w-0">
                           <Avatar src={u.avatarUrl} name={u.name} size="sm" className="bg-zinc-800" />
                           <div className="leading-tight truncate">
                               <p className="text-sm font-bold text-zinc-200 group-hover:text-white transition-colors truncate">{u.name}</p>
                               <p className="text-[10px] text-zinc-500 truncate">@{u.username}</p>
                           </div>
                       </Link>
                       <button onClick={() => handleFollow(u.username)} className="text-xs font-bold text-violet-400 hover:text-violet-300 hover:bg-violet-500/10 px-2 py-1 rounded transition-colors">Seguir</button>
                   </div>
               )) : <p className="text-xs text-zinc-500">Nenhuma sugestão.</p>}
            </div>
          </div>
      </aside>
    </AppShell>
  );
}