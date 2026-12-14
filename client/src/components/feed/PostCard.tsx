import type React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MessageCircle, Share2 } from 'lucide-react';
import { Avatar } from '../ui/Avatar';
import { VoteButtons } from './VoteButtons';
import { RichTextDisplay } from './RichTextDisplay';
import { PostOptions } from './PostOptions';

export interface PostCardData {
  id: string;
  content: string;
  createdAt: string;
  userVote?: number;
  author: {
    id: string;
    name: string;
    username: string;
    avatarUrl?: string | null;
  };
  project?: {
    id?: string;
    name: string;
    slug: string;
  } | null;
  _count?: {
    votes?: number;
    comments?: number;
  };
}

interface PostCardProps {
  post: PostCardData;
  showProject?: boolean;
  copied?: boolean;
  onVote: (e: React.MouseEvent, postId: string, value: 1 | -1) => void;
  onShare: (e: React.MouseEvent, postId: string) => void;
  onDeleteSuccess: (postId: string) => void;
  onEditSuccess: (updated: { id: string; content: string }) => void;
}

const formatPostDate = (dateString: string) => {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(dateString));
  } catch {
    return '';
  }
};

export function PostCard({
  post,
  showProject = false,
  copied = false,
  onVote,
  onShare,
  onDeleteSuccess,
  onEditSuccess,
}: PostCardProps) {
  const navigate = useNavigate();

  return (
    <article className="bg-zinc-900/60 backdrop-blur-md border border-zinc-800/80 rounded-2xl overflow-hidden hover:border-zinc-700/80 transition-all duration-300 shadow-sm hover:shadow-md hover:shadow-violet-900/5">
      <div className="flex h-full">
        <VoteButtons
          votes={post._count?.votes || 0}
          userVote={post.userVote || 0}
          onVote={(e, value) => onVote(e, post.id, value)}
          size="sm"
        />

        <div
          className={`flex-1 ${showProject ? 'p-4 sm:p-5' : 'p-4'} cursor-pointer hover:bg-zinc-900/40 transition-colors min-w-0`}
          onClick={() => navigate(`/post/${post.id}`)}
        >
          {showProject ? (
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar
                  src={post.author.avatarUrl}
                  name={post.author.name}
                  size="sm"
                  className="ring-1 ring-zinc-700"
                />
                <div className="flex items-center gap-2 flex-wrap text-sm">
                  {post.project ? (
                    <span
                      className="font-bold text-zinc-200 hover:underline cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/projects/${post.project!.slug}`);
                      }}
                    >
                      c/{post.project.name}
                    </span>
                  ) : (
                    <span className="font-bold text-zinc-500">Geral</span>
                  )}
                  <span className="text-zinc-600 text-[10px]">•</span>
                  <Link
                    to={`/profile/${post.author.username}`}
                    onClick={(e) => e.stopPropagation()}
                    className="text-zinc-400 hover:text-white transition-colors"
                  >
                    @{post.author.username}
                  </Link>
                  <span className="text-zinc-600 text-[10px]">•</span>
                  <span className="text-zinc-500 text-xs">{formatPostDate(post.createdAt)}</span>
                </div>
              </div>

              <PostOptions
                postId={post.id}
                authorId={post.author.id}
                initialContent={post.content}
                onDeleteSuccess={onDeleteSuccess}
                onEditSuccess={onEditSuccess}
              />
            </div>
          ) : (
            <div className="flex items-start justify-between mb-2 text-xs text-zinc-500">
              <div className="flex items-center gap-2">
                <Link
                  to={`/profile/${post.author.username}`}
                  onClick={(e) => e.stopPropagation()}
                  className="flex items-center gap-2 group"
                >
                  <Avatar
                    src={post.author.avatarUrl}
                    name={post.author.name}
                    size="xs"
                    className="bg-zinc-800"
                  />
                  <span className="font-bold text-zinc-300 group-hover:text-white transition-colors">
                    @{post.author.username}
                  </span>
                </Link>
                <span>•</span>
                <span>{formatPostDate(post.createdAt)}</span>
              </div>

              <PostOptions
                postId={post.id}
                authorId={post.author.id}
                initialContent={post.content}
                onDeleteSuccess={onDeleteSuccess}
                onEditSuccess={onEditSuccess}
              />
            </div>
          )}

          <div
            className={`${showProject ? 'mb-4' : 'mb-3'} text-sm relative max-h-[300px] overflow-hidden mask-linear-fade`}
          >
            <RichTextDisplay content={post.content} className="line-clamp-6" />
          </div>

          <div
            className={`flex ${showProject ? 'gap-3 text-zinc-500' : 'gap-4 text-zinc-500 pt-1'} text-xs font-bold`}
          >
            <button
              type="button"
              className={`flex items-center gap-2 hover:bg-zinc-800/50 ${showProject ? 'px-2 py-1.5 text-zinc-500 hover:text-zinc-300' : 'px-2 py-1'} rounded transition-colors`}
            >
              <MessageCircle size={16} /> <span>{post._count?.comments || 0} Comentários</span>
            </button>
            <button
              type="button"
              onClick={(e) => onShare(e, post.id)}
              className={`flex items-center gap-2 hover:bg-zinc-800/50 ${showProject ? 'px-2 py-1.5 text-zinc-500 hover:text-zinc-300' : 'px-2 py-1'} rounded transition-colors`}
            >
              <Share2 size={16} /> <span>{copied ? 'Link copiado!' : 'Compartilhar'}</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
