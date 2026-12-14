interface AvatarProps {
  src?: string | null;
  name?: string;
  alt?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const sizeClasses: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-5 h-5',
  sm: 'w-8 h-8',
  md: 'w-10 h-10',
  lg: 'w-12 h-12',
  xl: 'w-20 h-20',
};

export function Avatar({ src, name, alt, size = 'md', className = '' }: AvatarProps) {
  const displayName = name || alt || 'User';
  const fallbackSrc = `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=random`;

  return (
    <img
      src={src || fallbackSrc}
      alt={alt || displayName}
      loading="lazy"
      className={`${sizeClasses[size]} rounded-full object-cover shrink-0 ${className}`.trim()}
    />
  );
}
