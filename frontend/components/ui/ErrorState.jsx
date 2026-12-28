import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Card } from './Card';
import { Button } from './Button';

export function ErrorState({
  title = 'Unable to load content',
  message = 'An unexpected error occurred.',
  onRetry,
}) {
  return (
    <Card className="border-[#FF5364]/40 bg-[#131F30]">
      <div className="flex flex-col items-center text-center py-6 px-4 gap-3">
        <div className="h-11 w-11 rounded-xl bg-[#FF5364]/15 border border-[#FF5364]/30 flex items-center justify-center">
          <AlertTriangle className="h-5 w-5 text-[#FF5364]" aria-hidden="true" />
        </div>
        <div className="space-y-1 max-w-md">
          <h3 className="text-base font-semibold text-white">{title}</h3>
          <p className="text-sm text-[#A8B4C5]">{message}</p>
        </div>
        {onRetry && (
          <Button variant="secondary" size="sm" onClick={onRetry} leftIcon={RefreshCw}>
            Try again
          </Button>
        )}
      </div>
    </Card>
  );
}
