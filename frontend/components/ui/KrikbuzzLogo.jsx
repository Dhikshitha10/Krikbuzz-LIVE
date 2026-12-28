import { APP_NAME, APP_TAGLINE } from '../../utils/constants';

export function KrikbuzzLogo({
  size = 'md',
  showTagline = false,
  centered = false,
}) {
  const iconSize =
    size === 'lg' ? 'h-16 w-16' : size === 'sm' ? 'h-9 w-9' : 'h-10 w-10';

  if (centered) {
    return (
      <div className="flex flex-col items-center text-center gap-2">
        <img
          src="/krikbuzz-logo.svg"
          alt="KRIKBUZZ LIVE Cricket Emblem"
          className={`${iconSize} object-contain shrink-0 select-none`}
        />
        <div>
          <span className="font-display font-bold tracking-tight text-white text-xl block">
            {APP_NAME}
          </span>
          {showTagline && (
            <span className="text-xs text-[#A8B4C5] tracking-wide block mt-0.5">
              {APP_TAGLINE}
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5">
      <img
        src="/krikbuzz-logo.svg"
        alt="KRIKBUZZ LIVE Cricket Emblem"
        className={`${iconSize} object-contain shrink-0 select-none`}
      />
      <div className="leading-tight">
        <span className="font-display font-bold tracking-tight text-white text-base sm:text-lg block">
          {APP_NAME}
        </span>
        <span className="hidden sm:block text-[11px] text-[#A8B4C5] tracking-wide">
          {showTagline ? APP_TAGLINE : 'Match Centre'}
        </span>
      </div>
    </div>
  );
}
