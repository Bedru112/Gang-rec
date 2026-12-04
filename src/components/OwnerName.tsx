interface OwnerNameProps {
  nick: string;
  isAppOwner?: boolean;
  className?: string;
}

export function OwnerName({ nick, isAppOwner = false, className = '' }: OwnerNameProps) {
  if (!isAppOwner) {
    return <span className={`truncate ${className}`}>{nick}</span>;
  }

  return (
    <span
      title="dono do app"
      className={`relative inline-flex items-center group/owner cursor-default ${className}`}
    >
      <span className="text-purple-400 font-semibold truncate">{nick}</span>
      <span
        role="tooltip"
        className="pointer-events-none opacity-0 group-hover/owner:opacity-100 transition-opacity duration-150 absolute left-0 bottom-full mb-1.5 z-50 px-2 py-0.5 rounded-md bg-purple-950 border border-purple-500/50 text-purple-200 text-[10px] font-semibold whitespace-nowrap shadow-lg"
      >
        dono do app
      </span>
    </span>
  );
}
