import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { AppShell } from "../components/layout/AppShell";
import { Sidebar } from "../components/layout/Sidebar";
import { useAuth } from "../context/AuthContext";
import { projectService } from "../services/projectService";
import { CreatePostWidget } from "../components/feed/CreatePostWidget"; 
import { RichTextDisplay } from "../components/feed/RichTextDisplay";
import { PostOptions } from "../components/feed/PostOptions"; 
import { ProjectSidebar } from "../components/projects/ProjectSidebar"; 
import { EditProjectModal } from "../components/projects/EditProjectModal";
import { ProjectMembers } from "../components/projects/ProjectMembers";
import { ConfirmModal } from "../components/ui/ConfirmModal";
import api from "../services/api"; 
import { motion, Variants } from "framer-motion";
import { toast } from "sonner";
import { 
    Loader2, MessageCircle, ArrowBigUp, ArrowBigDown, Settings, 
    Share2, Users, ShieldCheck, Terminal, LogOut, UserPlus, X, Trash2, Lock
} from "lucide-react";

const postCardClass = "bg-zinc-900/60 backdrop-blur-md border border-zinc-800/80 rounded-2xl overflow-hidden hover:border-zinc-700/80 transition-all duration-300 shadow-sm hover:shadow-md hover:shadow-violet-900/5";

export default function ProjectPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  
  const [project, setProject] = useState<any>(null);
  const [posts, setPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Estados de Ação
  // const [joining, setJoining] = useState(false); // REMOVIDO: Não precisamos de loading no botão para UI Otimista
  const [inviting, setInviting] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showMembersModal, setShowMembersModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletingProject, setDeletingProject] = useState(false);
  
  const [inviteUsername, setInviteUsername] = useState("");
  const [inviteRole, setInviteRole] = useState<'MEMBER' | 'ADMIN'>('MEMBER');
  const [copiedPostId, setCopiedPostId] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    async function loadData() {
        try {
            setLoading(true);
            const projData = await projectService.getById(id!);
            if (cancelled) return;
            setProject(projData);
            const { data: postsData } = await api.get(`/social/projects/${projData.id}/posts`);
            if (!cancelled) setPosts(postsData);
        } catch (error) {
            if (!cancelled) console.error(error);
        } finally {
            if (!cancelled) setLoading(false);
        }
    }
    loadData();
    return () => {
      cancelled = true;
    };
  }, [id]);

  // --- LÓGICA OTIMISTA DE ENTRAR/SAIR ---
  const handleJoinLeave = async () => {
      if (!project) return;
      
      // 1. Guarda o estado anterior caso precise reverter
      const previousProjectState = { ...project };
      const wasMember = project.isMember;

      // 2. Atualiza a UI IMEDIATAMENTE (Otimista)
      setProject((prev: any) => ({
          ...prev,
          isMember: !wasMember,
          _count: {
              ...prev._count,
              members: wasMember ? prev._count.members - 1 : prev._count.members + 1
          }
      }));

      try {
          // 3. Faz a requisição em segundo plano
          if (wasMember) {
              await projectService.leave(project.id);
          } else {
              await projectService.join(project.id);
          }
      } catch (err) {
          console.error("Erro ao entrar/sair:", err);
          // 4. Se der erro, REVERTE para o estado anterior
          setProject(previousProjectState);
          toast.error("Não foi possível realizar a ação. Tente novamente.");
      }
  };

  const handleConfirmDeleteProject = async () => {
      if (!project) return;
      setDeletingProject(true);
      try {
          await projectService.delete(project.id);
          setShowDeleteModal(false);
          toast.success("Projeto excluído.");
          navigate('/feed');
      } catch (err: any) {
          console.error("Erro ao deletar projeto:", err);
          const errorMsg = err.response?.data?.message || "Erro ao excluir projeto";
          toast.error(errorMsg);
      } finally {
          setDeletingProject(false);
      }
  };

  const handleInvite = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!project) return;
      setInviting(true);
      try {
          await api.post(`/projects/${project.id}/invite`, { username: inviteUsername, role: inviteRole });
          setShowInviteModal(false);
          setInviteUsername("");
          toast.success("Convite enviado!");
      } catch (err: any) { toast.error(err?.response?.data?.message || "Erro ao convidar (Usuário não existe ou já é membro)"); }
      finally { setInviting(false); }
  };

  const handleNewPost = (newPost: any) => { 
      setPosts(prev => [newPost, ...prev]); 
      setProject((prev: any) => prev ? { ...prev, _count: { ...prev._count, posts: prev._count.posts + 1 } } : null);
  };

  const handleDeletePost = (postId: string) => {
      setPosts(prev => prev.filter(p => p.id !== postId));
      setProject((prev: any) => prev ? {
          ...prev,
          _count: { ...prev._count, posts: Math.max(0, prev._count.posts - 1) }
      } : null);
  };

  const handleEditPost = (updated: { id: string; content: string }) => {
      setPosts(prev => prev.map(p => p.id === updated.id ? { ...p, content: updated.content } : p));
  };

  const votePost = async (e: React.MouseEvent, postId: string, intent: number) => {
    e.stopPropagation();
    const target = posts.find(p => p.id === postId);
    if (!target) return;

    const previousUserVote = target.userVote || 0;
    const previousVotes = target._count?.votes || 0;

    setPosts(prev => prev.map(p => {
       if (p.id !== postId) return p;
       const currentVote = p.userVote || 0;
       let newVote = 0;
       let scoreDelta = 0;

       if (currentVote === intent) {
           newVote = 0;
           scoreDelta = -intent; 
       } else if (currentVote === 0) {
           newVote = intent;
           scoreDelta = intent;
       } else {
           newVote = intent;
           scoreDelta = intent * 2;
       }

       return {
           ...p,
           userVote: newVote,
           _count: { ...p._count, votes: p._count.votes + scoreDelta }
       };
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

  const formatDate = (dateString: string) => {
    try { return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(dateString)); } catch (e) { return ""; }
  };

  if (loading) return <AppShell><Sidebar /><div className="flex-1 flex items-center justify-center h-screen"><Loader2 className="animate-spin text-violet-500"/></div></AppShell>;
  if (!project) return <AppShell><Sidebar /><div className="flex-1 p-10 text-center text-zinc-500">Projeto não encontrado.</div></AppShell>;

  const canInvite = project.myRole === 'OWNER' || project.myRole === 'ADMIN';

  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    visible: { 
        opacity: 1,
        transition: { staggerChildren: 0.1 }
    }
  };

  const itemVariants: Variants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.4 } }
  };

  return (
    <AppShell>
      <Sidebar />

      <motion.div 
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        className="flex-1 flex min-w-0 pb-20 px-6 max-w-7xl mx-auto w-full gap-6"
      >
        
        {/* === ÁREA CENTRAL === */}
        <div className="flex-1 min-w-0 space-y-6">
            
            {/* HEADER RICO */}
            <motion.div variants={itemVariants} className="relative rounded-2xl overflow-hidden border border-zinc-800 bg-zinc-900/50 backdrop-blur-xl shadow-lg">
                <div className={`h-32 w-full bg-linear-to-r from-violet-900/40 to-blue-900/40 relative overflow-hidden group`}>
                    {project.bannerUrl ? (
                        <img src={project.bannerUrl} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" alt="Banner"/>
                    ) : (
                        <div className="w-full h-full bg-linear-to-r from-violet-900/40 to-blue-900/40">
                            <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20 mix-blend-soft-light"></div>
                        </div>
                    )}
                </div>
                
                <div className="px-6 pb-6">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end -mt-10 mb-4 gap-4">
                        <div className="flex items-end gap-4">
                            <motion.div 
                                initial={{ scale: 0.8, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{ delay: 0.2, type: "spring" }}
                                className="w-24 h-24 rounded-2xl bg-zinc-950 border-4 border-zinc-950 flex items-center justify-center text-4xl shadow-xl overflow-hidden relative shrink-0"
                            >
                                {project.avatarUrl ? <img src={project.avatarUrl} alt={project.name} className="w-full h-full object-cover"/> : <span className="font-bold text-white">{project.name[0]}</span>}
                            </motion.div>
                            <div className="mb-1 min-w-0">
                                <h1 className="text-3xl font-bold text-white flex items-center gap-2 truncate">
                                    {project.name}
                                    {project.ownerId === user?.id && (
                                        <span title="Dono do Projeto" className="flex items-center">
                                            <ShieldCheck size={20} className="text-yellow-500 shrink-0" />
                                        </span>
                                    )}
                                    {project.isPublic === false && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-800 border border-zinc-700 text-xs font-medium text-zinc-300 shrink-0">
                                            <Lock size={12} className="text-amber-400" />
                                            Privado
                                        </span>
                                    )}
                                </h1>
                                <p className="text-sm text-zinc-400 font-mono">c/{project.slug}</p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 mt-4 sm:mt-0">
                            {project.myRole === 'OWNER' && (
                                <button 
                                    onClick={() => setShowEditModal(true)} 
                                    className="p-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white rounded-xl border border-zinc-700 transition-all"
                                    title="Editar Projeto"
                                >
                                    <Settings size={18} />
                                </button>
                            )}
                            {canInvite && (
                                <button onClick={() => setShowInviteModal(true)} className="px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl font-bold text-xs border border-zinc-700 flex items-center gap-2 transition-all">
                                    <UserPlus size={14}/> <span className="hidden sm:inline">Convidar</span>
                                </button>
                            )}                           
                            {project.myRole === 'OWNER' ? (
                                <button 
                                    onClick={() => setShowDeleteModal(true)} 
                                    className={`px-6 py-2.5 rounded-xl font-bold text-xs transition-all shadow-lg flex items-center gap-2 bg-red-600/20 border border-red-500/50 text-red-400 hover:bg-red-600/30 hover:border-red-500 hover:text-red-300`}
                                >
                                    <Trash2 size={14}/> Excluir Projeto
                                </button>
                            ) : (
                                <button 
                                    onClick={handleJoinLeave} 
                                    className={`px-6 py-2.5 rounded-xl font-bold text-xs transition-all shadow-lg flex items-center gap-2 ${
                                        project.isMember 
                                        ? 'bg-zinc-800 border border-zinc-700 text-zinc-300 hover:border-red-500/50 hover:text-red-400 hover:bg-zinc-900' 
                                        : 'bg-violet-600 hover:bg-violet-700 text-white hover:scale-105'
                                    }`}
                                >
                                    {project.isMember ? <><LogOut size={14}/> Sair</> : <><UserPlus size={14}/> Participar</>}
                                </button>
                            )}
                        </div>
                    </div>

                    <p className="text-zinc-300 mb-6 text-sm leading-relaxed max-w-2xl">
                        {project.description || "Sem descrição definida."}
                    </p>

                    <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-zinc-500 border-t border-zinc-800/50 pt-4">
                        <button 
                          onClick={() => setShowMembersModal(true)}
                          className="flex items-center gap-1.5 text-zinc-300 bg-zinc-800/30 px-2 py-1 rounded-md border border-zinc-800/50 hover:bg-zinc-800/50 hover:text-violet-300 transition-colors cursor-pointer"
                        >
                            <Users size={14} className="text-violet-400"/> {project._count?.members || 0} Membros
                        </button>
                        <span className="flex items-center gap-1.5 text-zinc-300 bg-zinc-800/30 px-2 py-1 rounded-md border border-zinc-800/50">
                            <Terminal size={14} className="text-emerald-400"/> {project._count?.posts || 0} Posts
                        </span>
                        
                        <div className="h-4 w-px bg-zinc-800 mx-1 hidden sm:block"></div>
                        
                        {project.tags && project.tags.length > 0 ? (
                            project.tags.map((tag: string) => (
                                <span key={tag} className="text-zinc-400 hover:text-violet-300 transition-colors cursor-pointer">#{tag}</span>
                            ))
                        ) : (
                            <span className="text-zinc-600 italic">Sem tags</span>
                        )}
                    </div>
                </div>
            </motion.div>

            {/* Widget de Post */}
            <motion.div variants={itemVariants}>
                {project.isMember ? (
                    <CreatePostWidget projectId={project.id} onPostCreated={handleNewPost} />
                ) : (
                    <div className="bg-zinc-900/20 border border-dashed border-zinc-800 rounded-2xl p-8 text-center animate-in fade-in duration-700">
                        <p className="text-zinc-400 font-bold mb-1 flex items-center justify-center gap-2"><ShieldCheck size={18}/> Modo Visitante</p>
                        <p className="text-xs text-zinc-500">Entre na comunidade para postar, interagir e ver canais exclusivos.</p>
                    </div>
                )}
            </motion.div>
            
            {/* LISTA DE POSTS */}
            <motion.div variants={itemVariants} className="space-y-4">
                {posts.map((post) => (
                    <article key={post.id} className={postCardClass}>
                        <div className="flex h-full">
                            <div className="w-12 bg-zinc-950/30 flex flex-col items-center py-3 border-r border-zinc-800/50 gap-1 shrink-0">
                                <button aria-label="Votar positivamente" onClick={(e) => votePost(e, post.id, 1)} className={`p-1 rounded transition-all active:scale-90 ${post.userVote === 1 ? 'text-orange-500 bg-orange-500/10' : 'text-zinc-500 hover:text-orange-500 hover:bg-zinc-800/50'}`}>
                                    <ArrowBigUp size={24} strokeWidth={2} className={post.userVote === 1 ? 'fill-orange-500/20' : ''} />
                                </button>
                                <span className={`font-bold text-sm my-1 ${post.userVote !== 0 ? (post.userVote === 1 ? 'text-orange-500' : 'text-violet-500') : 'text-zinc-200'}`}>{post._count?.votes || 0}</span>
                                <button aria-label="Votar negativamente" onClick={(e) => votePost(e, post.id, -1)} className={`p-1 rounded transition-all active:scale-90 ${post.userVote === -1 ? 'text-violet-500 bg-violet-500/10' : 'text-zinc-500 hover:text-violet-500 hover:bg-zinc-800/50'}`}>
                                    <ArrowBigDown size={24} strokeWidth={2} className={post.userVote === -1 ? 'fill-violet-500/20' : ''} />
                                </button>
                            </div>
                            
                            <div className="flex-1 p-4 cursor-pointer hover:bg-zinc-900/40 transition-colors" onClick={() => navigate(`/post/${post.id}`)}>
                                <div className="flex items-start justify-between mb-2 text-xs text-zinc-500">
                                    <div className="flex items-center gap-2">
                                        <Link to={`/profile/${post.author.username}`} onClick={e => e.stopPropagation()} className="flex items-center gap-2 group">
                                            <img src={post.author.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(post.author.name)}`} alt={post.author.name} className="w-5 h-5 rounded-full bg-zinc-800"/>
                                            <span className="font-bold text-zinc-300 group-hover:text-white transition-colors">@{post.author.username}</span>
                                        </Link>
                                        <span>•</span>
                                        <span>{formatDate(post.createdAt)}</span>
                                    </div>
                                    <PostOptions
                                        postId={post.id}
                                        authorId={post.author.id}
                                        initialContent={post.content}
                                        onDeleteSuccess={handleDeletePost}
                                        onEditSuccess={handleEditPost}
                                    />
                                </div>
                                
                                <div className="mb-3 text-sm relative max-h-[300px] overflow-hidden mask-linear-fade">
                                    <RichTextDisplay content={post.content} className="line-clamp-6" />
                                </div>
                                
                                <div className="flex gap-4 text-zinc-500 text-xs font-bold pt-1">
                                    <button className="flex items-center gap-2 hover:bg-zinc-800/50 px-2 py-1 rounded transition-colors"><MessageCircle size={16}/> {post._count?.comments || 0} Comentários</button>
                                    <button onClick={(e) => handleSharePost(e, post.id)} className="flex items-center gap-2 hover:bg-zinc-800/50 px-2 py-1 rounded transition-colors"><Share2 size={16}/> {copiedPostId === post.id ? "Link copiado!" : "Compartilhar"}</button>
                                </div>
                            </div>
                        </div>
                    </article>
                ))}
                
                {posts.length === 0 && (
                    <div className="text-center py-10 text-zinc-600 text-sm">Nenhum post encontrado.</div>
                )}
            </motion.div>
        </div>

        {/* === SIDEBAR DIREITA === */}
        {project.groupedMembers && (
            <motion.div variants={itemVariants}>
                <ProjectSidebar groupedMembers={project.groupedMembers} />
            </motion.div>
        )}

      </motion.div>

      {/* MODAL DE CONVITE */}
      {showInviteModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
              <div className="bg-zinc-900 border border-zinc-800 w-full max-w-md rounded-2xl p-6 shadow-2xl animate-in zoom-in-95">
                  <div className="flex justify-between items-center mb-6">
                      <h3 className="text-lg font-bold text-white">Convidar para o Projeto</h3>
                      <button onClick={() => setShowInviteModal(false)} className="text-zinc-500 hover:text-white"><X size={20}/></button>
                  </div>
                  
                  <form onSubmit={handleInvite} className="space-y-4">
                      <div>
                          <label className="block text-xs font-bold text-zinc-400 mb-1 uppercase">Username</label>
                          <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-xl px-3 focus-within:border-violet-500 transition-colors">
                              <span className="text-zinc-500">@</span>
                              <input 
                                  value={inviteUsername} onChange={e => setInviteUsername(e.target.value)}
                                  className="w-full bg-transparent border-none text-white p-2.5 focus:ring-0 text-sm outline-none"
                                  placeholder="ex: lucasdev" required
                              />
                          </div>
                      </div>

                      <div>
                          <label className="block text-xs font-bold text-zinc-400 mb-2 uppercase">Cargo</label>
                          <div className="grid grid-cols-2 gap-3">
                              <button type="button" onClick={() => setInviteRole('MEMBER')} className={`p-3 rounded-xl border text-sm font-bold transition-all ${inviteRole === 'MEMBER' ? 'bg-zinc-800 border-zinc-600 text-white' : 'border-zinc-800 text-zinc-500 hover:bg-zinc-800/50'}`}>
                                  Membro
                              </button>
                              <button type="button" onClick={() => setInviteRole('ADMIN')} className={`p-3 rounded-xl border text-sm font-bold transition-all ${inviteRole === 'ADMIN' ? 'bg-violet-600/20 border-violet-500 text-violet-200' : 'border-zinc-800 text-zinc-500 hover:bg-zinc-800/50'}`}>
                                  Desenvolvedor
                              </button>
                          </div>
                      </div>

                      <button type="submit" disabled={inviting} className="w-full bg-violet-600 hover:bg-violet-700 text-white font-bold py-3 rounded-xl mt-2 flex justify-center items-center gap-2 transition-colors">
                          {inviting ? <Loader2 className="animate-spin"/> : "Enviar Convite"}
                      </button>
                  </form>
              </div>
          </div>
      )}

    {/* MODAL DE EDIÇÃO */}
    {showEditModal && (
        <EditProjectModal 
            project={project} 
            onClose={() => setShowEditModal(false)}
            onUpdateSuccess={(updatedProj) => {
                setProject((prev: any) => ({ ...prev, ...updatedProj }));
            }}
        />
    )}

    {/* MODAL DE MEMBROS */}
    <ProjectMembers 
        projectId={project?.id || ''}
        projectOwnerId={project?.ownerId || ''}
        isOpen={showMembersModal}
        onClose={() => setShowMembersModal(false)}
        onMemberRemoved={(memberId: string) => {
            setProject((prev: any) => prev ? ({
                ...prev,
                _count: { ...prev._count, members: Math.max(0, prev._count.members - 1) }
            }) : null);
        }}
    />
    {/* MODAL DE EXCLUSÃO DE PROJETO */}
    <ConfirmModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={handleConfirmDeleteProject}
        title="Excluir Projeto?"
        description="Tem certeza que deseja excluir este projeto? Esta ação não pode ser desfeita e removerá posts e membros."
        confirmText="Sim, excluir"
        isDestructive={true}
        isLoading={deletingProject}
    />
    </AppShell>
  );
}