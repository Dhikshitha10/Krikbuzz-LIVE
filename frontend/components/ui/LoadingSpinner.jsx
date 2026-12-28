import { Loader2 } from 'lucide-react';

export function LoadingSpinner({ label = 'Loading...', fullScreen = false, size = 'md' }) {
  const sizeClass = size === 'lg' ? 'h-8 w-8' : size === 'sm' ? 'h-4 w-4' : 'h-6 w-6';

  const content = (
    <div
      className="flex flex-col items-center justify-center gap-3 text-[#A8B4C5]"
      role="status"
      aria-live="polite"
    >
      <Loader2 className={`${sizeClass} animate-spin text-[#C7F36B]`} aria-hidden="true" />
      {label && <span className="text-sm font-medium">{label}</span>}
    </div>
  );

  if (fullScreen) {
    return (
      <div className="min-h-screen bg-[#090F1C] flex items-center justify-center p-6">
        {content}
      </div>
    );
  }

  return content;
}
