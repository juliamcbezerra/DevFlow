import { useState } from "react";
import { X, Loader2, Save, Globe, Lock } from "lucide-react";
import { toast } from "sonner";
import { projectService } from "../../services/projectService";
import { ImagePickerModal } from "../ui/ImagePickerModal";
import { ImageInput } from "../ui/ImageInput";
import { useImagePicker } from "../../hooks/useImagePicker";
import { motion, Variants } from "framer-motion";

interface EditProjectModalProps {
  project: any;
  onClose: () => void;
  onUpdateSuccess: (updatedProject: any) => void;
}

export function EditProjectModal({ project, onClose, onUpdateSuccess }: EditProjectModalProps) {
  const [loading, setLoading] = useState(false);
  
  // Estados do Formulário
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description || "");
  const [avatarUrl, setAvatarUrl] = useState(project.avatarUrl || "");
  const [bannerUrl, setBannerUrl] = useState(project.bannerUrl || "");
  const [isPublic, setIsPublic] = useState<boolean>(project.isPublic ?? true);
  
  // Tags
  const [tags, setTags] = useState<string[]>(project.tags || []);
  const [customTag, setCustomTag] = useState("");

  // Image Pickers
  const logoPicker = useImagePicker({
    onSuccess: (url) => setAvatarUrl(url),
    folderType: "project-images"
  });

  const bannerPicker = useImagePicker({
    onSuccess: (url) => setBannerUrl(url),
    folderType: "project-banners"
  });

  const suggestedTags = [
    "React", "Node.js", "TypeScript", "Python", "DevOps", 
    "UI/UX", "Mobile", "AI", "Open Source", "Game Dev"
  ];

  const toggleTag = (tag: string) => {
      if (!tag.trim()) return;
      setTags(prev => {
          const exists = prev.includes(tag);
          return exists ? prev.filter(t => t !== tag) : [...prev, tag];
      });
  };

  const handleCustomTagKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
          e.preventDefault(); 
          toggleTag(customTag);
          setCustomTag("");
      }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const updated = await projectService.update(project.id, {
        name,
        description,
        avatarUrl,
        bannerUrl,
        tags,
        isPublic
      });

      toast.success("Projeto atualizado!");
      onUpdateSuccess(updated);
      onClose();
    } catch (error: any) {
      console.error(error);
      toast.error(error?.response?.data?.message || "Erro ao editar projeto.");
    } finally {
      setLoading(false);
    }
  };

  // Variantes de Animação
  const modalVariant: Variants = {
    hidden: { opacity: 0, scale: 0.95 },
    visible: { 
        opacity: 1, scale: 1,
        transition: { duration: 0.2, ease: "easeOut" }
    },
    exit: { opacity: 0, scale: 0.95, transition: { duration: 0.15 } }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-project-title"
    >
      <motion.div 
        variants={modalVariant}
        initial="hidden"
        animate="visible"
        exit="exit"
        className="bg-zinc-900 border border-zinc-800 w-full max-w-2xl rounded-2xl shadow-2xl flex flex-col max-h-[90vh]"
      >
        
        {/* HEADER */}
        <div className="flex justify-between items-center p-6 border-b border-zinc-800 shrink-0">
          <div>
            <h2 id="edit-project-title" className="text-xl font-bold text-white">Editar Projeto</h2>
            <p className="text-sm text-zinc-400">Atualize as informações visuais e dados.</p>
          </div>
          <button type="button" aria-label="Fechar" onClick={onClose} className="text-zinc-500 hover:text-white transition-colors p-1 hover:bg-zinc-800 rounded">
            <X size={24} />
          </button>
        </div>

        {/* BODY */}
        <div className="p-6 overflow-y-auto custom-scrollbar">
          <form id="edit-project-form" onSubmit={handleSubmit} className="space-y-6">
            
            {/* Imagens (Avatar e Banner) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                    <label className="text-xs font-bold text-zinc-500 uppercase">Logo do Projeto</label>
                    <ImageInput
                        imageUrl={avatarUrl}
                        placeholder="Clique para adicionar"
                        onClick={logoPicker.openPicker}
                        size="lg"
                    />
                </div>
                <div className="space-y-2">
                    <label className="text-xs font-bold text-zinc-500 uppercase">Banner do Projeto</label>
                    <ImageInput
                        imageUrl={bannerUrl}
                        placeholder="Clique para adicionar"
                        onClick={bannerPicker.openPicker}
                        size="lg"
                    />
                </div>
            </div>

            {/* Image Picker Modals (Renderizados apenas se abertos) */}
            {logoPicker.isOpen && (
                <ImagePickerModal
                    isOpen={logoPicker.isOpen}
                    onClose={logoPicker.closePicker}
                    onImageSelect={logoPicker.handleImageSelect}
                    title="Logo do Projeto"
                    description="Faça upload ou insira um link para o logo"
                    currentImage={avatarUrl}
                    folderType="project-images"
                />
            )}
            {bannerPicker.isOpen && (
                <ImagePickerModal
                    isOpen={bannerPicker.isOpen}
                    onClose={bannerPicker.closePicker}
                    onImageSelect={bannerPicker.handleImageSelect}
                    title="Banner do Projeto"
                    description="Faça upload ou insira um link para o banner"
                    currentImage={bannerUrl}
                    folderType="project-banners"
                />
            )}

            {/* Nome */}
            <div className="space-y-2">
                <label className="text-xs font-bold text-zinc-500 uppercase">Nome do Projeto</label>
                <input 
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-zinc-950/50 p-3 rounded-xl border border-zinc-800 focus:border-violet-500/50 transition-colors text-sm text-white focus:outline-none"
                />
            </div>

            {/* Descrição */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-zinc-500 uppercase">Descrição</label>
              <textarea 
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full bg-zinc-950/50 p-3 rounded-xl border border-zinc-800 focus:border-violet-500/50 transition-colors text-sm text-white focus:outline-none resize-none h-24"
              />
            </div>

            {/* Visibilidade */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-zinc-500 uppercase">Visibilidade</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setIsPublic(true)}
                  className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${isPublic ? 'bg-violet-600/15 border-violet-500 text-white' : 'bg-zinc-950/50 border-zinc-800 text-zinc-400 hover:border-zinc-700'}`}
                >
                  <Globe size={18} className={isPublic ? 'text-violet-400 mt-0.5 shrink-0' : 'text-zinc-500 mt-0.5 shrink-0'} />
                  <div>
                    <div className="text-sm font-bold">Público</div>
                    <div className="text-[11px] text-zinc-400">Visível para toda a comunidade</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPublic(false)}
                  className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${!isPublic ? 'bg-amber-500/10 border-amber-500 text-white' : 'bg-zinc-950/50 border-zinc-800 text-zinc-400 hover:border-zinc-700'}`}
                >
                  <Lock size={18} className={!isPublic ? 'text-amber-400 mt-0.5 shrink-0' : 'text-zinc-500 mt-0.5 shrink-0'} />
                  <div>
                    <div className="text-sm font-bold">Privado</div>
                    <div className="text-[11px] text-zinc-400">Acesso apenas para membros</div>
                  </div>
                </button>
              </div>
            </div>

            {/* Tags */}
            <div className="space-y-2">
                <label className="text-xs font-bold text-zinc-500 uppercase">Tags</label>
                <div className="min-h-[50px] mb-3 p-3 bg-zinc-950/30 border border-zinc-800/50 rounded-xl flex flex-wrap gap-2">
                    {tags.map(tag => (
                        <button key={tag} type="button" onClick={() => toggleTag(tag)} className="px-3 py-1 bg-violet-500/20 text-violet-300 border border-violet-500/40 rounded-lg text-xs font-bold flex items-center gap-1 hover:bg-red-500/20 hover:text-red-400 transition-all group">
                            #{tag} <X size={12}/>
                        </button>
                    ))}
                    <input 
                        value={customTag}
                        onChange={(e) => setCustomTag(e.target.value)}
                        onKeyDown={handleCustomTagKeyDown}
                        placeholder="Adicionar..." 
                        className="bg-transparent text-sm text-white focus:outline-none min-w-20 placeholder:text-zinc-600"
                    />
                </div>
                {/* Sugestões */}
                <div className="flex flex-wrap gap-2">
                    {suggestedTags.filter(t => !tags.includes(t)).map(tag => (
                        <button key={tag} type="button" onClick={() => toggleTag(tag)} className="px-2 py-1 rounded-lg text-xs font-bold border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white transition-all">
                            + {tag}
                        </button>
                    ))}
                </div>
            </div>

          </form>
        </div>

        {/* FOOTER */}
        <div className="p-6 border-t border-zinc-800 bg-zinc-900/50 rounded-b-2xl shrink-0 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="px-4 py-2 text-zinc-400 hover:text-white font-bold text-sm transition-colors">Cancelar</button>
          <button form="edit-project-form" type="submit" disabled={loading} className="bg-violet-600 hover:bg-violet-700 text-white px-6 py-2 rounded-xl font-bold text-sm transition-all shadow-lg flex items-center gap-2">
            {loading ? <Loader2 className="animate-spin" /> : <><Save size={16}/> Salvar Alterações</>}
          </button>
        </div>

      </motion.div>
    </div>
  );
}