import { useState } from 'react';
import { X } from 'lucide-react';

interface TagSelectorProps {
  tags: string[];
  onChange: (nextTags: string[]) => void;
  suggestedTags?: string[];
  normalize?: boolean;
  placeholder?: string;
  maxTags?: number;
}

export function TagSelector({
  tags,
  onChange,
  suggestedTags = [],
  normalize = false,
  placeholder = 'Adicionar...',
  maxTags,
}: TagSelectorProps) {
  const [customTag, setCustomTag] = useState('');

  const formatTag = (raw: string) => (normalize ? raw.trim().toLowerCase() : raw.trim());
  const compareKey = (raw: string) => (normalize ? raw.trim().toLowerCase() : raw.trim());

  const toggleTag = (rawTag: string) => {
    const formatted = formatTag(rawTag);
    if (!formatted) return;

    const targetKey = compareKey(formatted);
    const exists = tags.some((t) => compareKey(t) === targetKey);

    if (exists) {
      onChange(tags.filter((t) => compareKey(t) !== targetKey));
      return;
    }

    if (maxTags !== undefined && tags.length >= maxTags) return;
    onChange([...tags, formatted]);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const formatted = formatTag(customTag);
      if (formatted) {
        const targetKey = compareKey(formatted);
        if (!tags.some((t) => compareKey(t) === targetKey)) {
          if (maxTags === undefined || tags.length < maxTags) {
            onChange([...tags, formatted]);
          }
        }
        setCustomTag('');
      }
    }
  };

  const availableSuggestions = suggestedTags.filter(
    (suggestion) => !tags.some((t) => compareKey(t) === compareKey(suggestion)),
  );

  return (
    <div className="space-y-3">
      <div className="min-h-[50px] p-3 bg-zinc-950/30 border border-zinc-800/50 rounded-xl flex flex-wrap gap-2">
        {tags.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => toggleTag(tag)}
            className="px-3 py-1 bg-violet-500/20 text-violet-300 border border-violet-500/40 rounded-lg text-xs font-bold flex items-center gap-1 hover:bg-red-500/20 hover:text-red-400 hover:border-red-500/50 transition-all group"
          >
            #{tag} <X size={12} className="opacity-70 group-hover:opacity-100" />
          </button>
        ))}
        <input
          value={customTag}
          onChange={(e) => setCustomTag(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="bg-transparent text-sm text-white focus:outline-none min-w-24 flex-1 placeholder:text-zinc-600"
        />
      </div>

      {availableSuggestions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {availableSuggestions.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => toggleTag(tag)}
              className="px-2.5 py-1 rounded-lg text-xs font-bold border border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-600 hover:text-white transition-all"
            >
              + {tag}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
