import { Link } from 'react-router-dom';
import { Home } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';

export function NotFoundPage() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <Card className="max-w-md w-full text-center p-8 space-y-4">
        <p className="text-sm font-semibold uppercase tracking-widest text-[#FF5364]">
          404 • Out of Bounds
        </p>
        <h1 className="text-2xl font-display font-bold text-white">Page not found</h1>
        <p className="text-sm text-[#A8B4C5]">
          The route you requested does not exist in KRIKBUZZ LIVE.
        </p>
        <div className="pt-2">
          <Link to="/">
            <Button variant="primary" leftIcon={Home}>
              Back to Home
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
