import { useState, useRef, useEffect } from "react";
import { MoreHorizontal, Trash2, Share2, Pencil, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../context/AuthContext";
import api from "../../services/api";
import { ConfirmModal } from "../ui/ConfirmModal"; 

interface PostOptionsProps {
  postId: string;
  authorId: string;
  initialContent?: string;
  onDeleteSuccess: (postId: string) => void;
  onEditSuccess?: (updatedPost: { id: string; content: string }) => void;
}

export function PostOptions({ postId, authorId, initialContent = "", onDeleteSuccess, onEditSuccess }: PostOptionsProps) {
  const { user } = useAuth();
  
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [modalState, setModalState] = useState<'NONE' | 'DELETE' | 'EDIT'>('NONE');
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editContent, setEditContent] = useState(initialContent);
  
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleConfirmDelete = async () => {
    setIsDeleting(true);
    try {
      await api.delete(`/social/posts/${postId}`);
      onDeleteSuccess(postId);
      setModalState('NONE');
      toast.success("Publicação excluída.");
    } catch (error) {
      console.error("Erro ao deletar:", error);
      toast.error("Erro ao excluir post.");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleOpenEdit = () => {
    setEditContent(initialContent);
    setIsMenuOpen(false);
    setModalState('EDIT');
  };

  const handleConfirmEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editContent.trim()) {
      toast.error("O conteúdo do post não pode ficar vazio.");
      return;
    }

    setIsSavingEdit(true);
    try {
      const { data } = await api.patch(`/social/posts/${postId}`, { content: editContent });
      onEditSuccess?.({ id: postId, content: data?.content ?? editContent });
      setModalState('NONE');
      toast.success("Publicação atualizada!");
    } catch (error: any) {
      console.error("Erro ao editar:", error);
      toast.error(error?.response?.data?.message || "Erro ao atualizar post.");
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/post/${postId}`);
      toast.success("Link copiado para a área de transferência!");
    } catch {
      toast.error("Não foi possível copiar o link.");
    }
    setIsMenuOpen(false);
  };

  if (!user) return null;
  const isOwner = user.id === authorId;

  return (
    <>
      <div className="relative z-20" ref={menuRef} onClick={e => e.stopPropagation()}>
        <button 
          onClick={() => setIsMenuOpen(!isMenuOpen)}
          className={`p-1.5 rounded-lg transition-colors ${isMenuOpen ? 'bg-zinc-800 text-zinc-200' : 'text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800'}`}
        >
          <MoreHorizontal size={20} />
        </button>

        {isMenuOpen && (
          <div className="absolute right-0 top-full mt-2 w-48 bg-zinc-950 border border-zinc-800 rounded-xl shadow-xl shadow-black/80 overflow-hidden animate-in fade-in zoom-in-95 duration-200 ring-1 ring-white/5">
            <div className="p-1">
              <button 
                  onClick={handleShare}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-800 rounded-lg transition-colors text-left font-medium"
              >
                  <Share2 size={16} /> Compartilhar
              </button>

              {isOwner && (
                <>
                  <div className="h-px bg-zinc-800 my-1 mx-2"></div>
                  {onEditSuccess && (
                    <button
                      onClick={handleOpenEdit}
                      className="w-full flex items-center gap-2 px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-800 rounded-lg transition-colors text-left font-medium"
                    >
                      <Pencil size={16} />
                      Editar Post
                    </button>
                  )}
                  <button 
                      onClick={() => { setIsMenuOpen(false); setModalState('DELETE'); }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-400 hover:bg-red-500/10 hover:text-red-300 rounded-lg transition-colors text-left font-medium"
                  >
                      <Trash2 size={16} /> 
                      Excluir Post
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* MODAL DE DELETAR */}
      <ConfirmModal 
        isOpen={modalState === 'DELETE'}
        onClose={() => setModalState('NONE')}
        onConfirm={handleConfirmDelete}
        title="Excluir Publicação?"
        description="Esta ação é irreversível. O conteúdo será removido permanentemente."
        confirmText="Sim, excluir"
        isDestructive={true}
        isLoading={isDeleting}
      />

      {/* MODAL DE EDITAR */}
      {modalState === 'EDIT' && (
        <div
          className="fixed inset-0 z-100 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`edit-post-title-${postId}`}
          onClick={(e) => {
            e.stopPropagation();
            if (!isSavingEdit) setModalState('NONE');
          }}
        >
          <div
            className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-lg p-6 shadow-2xl animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 id={`edit-post-title-${postId}`} className="text-lg font-bold text-white">
                Editar Publicação
              </h3>
              <button
                type="button"
                aria-label="Fechar modal"
                disabled={isSavingEdit}
                onClick={() => setModalState('NONE')}
                className="text-zinc-500 hover:text-white transition-colors"
              >
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleConfirmEdit} className="space-y-4">
              <textarea
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                rows={6}
                placeholder="Escreva o conteúdo da sua publicação..."
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-sm text-zinc-200 focus:border-violet-500 outline-none resize-y"
              />
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  disabled={isSavingEdit}
                  onClick={() => setModalState('NONE')}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-zinc-300 bg-zinc-800 hover:bg-zinc-700 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit || !editContent.trim()}
                  className="px-4 py-2 rounded-xl text-sm font-bold text-white bg-violet-600 hover:bg-violet-500 disabled:opacity-50 transition-colors flex items-center gap-2"
                >
                  {isSavingEdit && <Loader2 size={16} className="animate-spin" />}
                  {isSavingEdit ? "Salvando..." : "Salvar alterações"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}