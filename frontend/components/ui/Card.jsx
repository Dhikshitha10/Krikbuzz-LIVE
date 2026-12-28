export function Card({
  children,
  className = '',
  padding = 'p-5',
  interactive = false,
  ...props
}) {
  return (
    <div
      className={[
        'rounded-2xl bg-[#131F30] border border-[#26374A] shadow-card',
        interactive ? 'transition-colors duration-150 hover:border-[#39C6B5]/60' : '',
        padding,
        className,
      ].join(' ')}
      {...props}
    >
      {children}
    </div>
  );
}
