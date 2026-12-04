import React, { forwardRef } from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  leadingIcon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(({
  label,
  error,
  helperText,
  leadingIcon,
  trailingIcon,
  className = '',
  id,
  ...props
}, ref) => {
  const inputId = id || props.name;

  return (
    <div className="w-full text-right">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-[11px] font-bold text-[#8A857B] mb-1.5"
        >
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {leadingIcon && (
          <div className="absolute right-3.5 text-[#C9A96A] pointer-events-none flex items-center">
            {leadingIcon}
          </div>
        )}
        <input
          ref={ref}
          id={inputId}
          className={`w-full min-h-[46px] py-3 bg-[#141418] border text-[#EDE8DF] placeholder-[#6B665D] rounded-[2px] text-sm transition-all duration-200 outline-none focus:outline-none ${
            leadingIcon ? 'pr-10 pl-4' : 'px-4'
          } ${trailingIcon ? 'pl-10' : ''} ${
            error
              ? 'border-[#B85A5A] focus:border-[#B85A5A] focus:ring-2 focus:ring-[#B85A5A]/30'
              : 'border-[#EDE8DF]/15 hover:border-[#EDE8DF]/30 focus:border-[#C9A96A] focus:ring-2 focus:ring-[#C9A96A]/35'
          } ${className}`}
          {...props}
        />
        {trailingIcon && (
          <div className="absolute left-3.5 text-[#8A857B] pointer-events-none flex items-center">
            {trailingIcon}
          </div>
        )}
      </div>
      {error && <p className="text-xs text-[#D88282] font-medium mt-1.5">{error}</p>}
      {!error && helperText && <p className="text-[11px] text-[#8A857B] font-normal mt-1.5">{helperText}</p>}
    </div>
  );
});

Input.displayName = 'Input';
