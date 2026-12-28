import { Radio } from 'lucide-react';
import { Card } from './Card';

export function EmptyState({
  icon: Icon = Radio,
  title,
  description,
  badge,
  action,
}) {
  return (
    <Card className="text-center">
      <div className="flex flex-col items-center justify-center py-10 px-4 gap-4 max-w-lg mx-auto">
        <div className="h-12 w-12 rounded-2xl bg-[#090F1C] border border-[#26374A] flex items-center justify-center">
          <Icon className="h-6 w-6 text-[#39C6B5]" aria-hidden="true" />
        </div>
        {badge && (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#39C6B5]/15 text-[#39C6B5] border border-[#39C6B5]/30">
            {badge}
          </span>
        )}
        <div className="space-y-1.5">
          <h2 className="text-lg font-display font-semibold text-white">{title}</h2>
          <p className="text-sm text-[#A8B4C5] leading-relaxed">{description}</p>
        </div>
        {action && <div className="pt-1">{action}</div>}
      </div>
    </Card>
  );
}
