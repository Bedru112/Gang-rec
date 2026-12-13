import { memo, useEffect, useState } from 'react';
import { getInitials } from '../utils/avatar';

interface AvatarProps {
  src: string | null;
  nick: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-base',
  xl: 'h-24 w-24 text-2xl',
};

export const Avatar = memo(function Avatar({
  src,
  nick,
  size = 'md',
  className = '',
}: AvatarProps) {
  const sizeCls = SIZE_CLASSES[size];
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  if (src && !imgFailed) {
    return (
      <img
        src={src}
        alt={nick ? `Foto de perfil de ${nick}` : 'Foto de perfil'}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeCls} rounded-full object-cover bg-zinc-900 border border-zinc-700/80 shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={nick ? `Iniciais de ${nick}` : 'Iniciais do usuário'}
      className={`${sizeCls} rounded-full bg-zinc-800 border border-zinc-700/80 text-zinc-200 font-display font-semibold flex items-center justify-center shrink-0 select-none ${className}`}
    >
      {getInitials(nick)}
    </div>
  );
});
