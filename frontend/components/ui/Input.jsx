import { forwardRef, useId } from 'react';

export const Input = forwardRef(function Input(
  {
    label,
    error,
    hint,
    id,
    type = 'text',
    rightElement,
    className = '',
    ...props
  },
  ref
) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;

  return (
    <div className="space-y-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-[#A8B4C5]"
        >
          {label}
        </label>
      )}
      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          type={type}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          className={[
            'w-full rounded-xl bg-[#090F1C] border px-3.5 py-2.5 text-sm text-white placeholder-[#64748B]',
            'transition-colors duration-150',
            error
              ? 'border-[#FF5364] focus:border-[#FF5364]'
              : 'border-[#26374A] focus:border-[#39C6B5]',
            rightElement ? 'pr-11' : '',
            className,
          ].join(' ')}
          {...props}
        />
        {rightElement && (
          <div className="absolute inset-y-0 right-0 flex items-center pr-3">
            {rightElement}
          </div>
        )}
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-xs text-[#FF5364]">
          {error}
        </p>
      )}
      {!error && hint && (
        <p id={hintId} className="text-xs text-[#A8B4C5]">
          {hint}
        </p>
      )}
    </div>
  );
});
