import React, { useEffect } from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { AlertTriangle, CheckCircle2, Clock, X, XCircle } from 'lucide-react';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}) => {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 disabled:pointer-events-none cursor-pointer';
  const sizes = {
    sm: 'min-h-[40px] px-3.5 py-2 text-xs',
    md: 'min-h-[44px] px-4 py-2.5 text-sm',
  };
  const variants = {
    primary: 'bg-[#064E3B] text-white hover:bg-[#04392B]',
    secondary: 'bg-[#F4F0E8] text-[#1C1917] hover:bg-[#E8E1D4] border border-[#E5DFD3]',
    outline: 'bg-white text-[#1C1917] border border-[#D3C9B7] hover:bg-[#FAF8F4]',
    ghost: 'bg-transparent text-[#57534E] hover:bg-[#F4F0E8] hover:text-[#1C1917]',
    danger: 'bg-[#B91C1C] text-white hover:bg-[#991B1B]',
  };
  return (
    <button className={cn(base, sizes[size], variants[variant], className)} {...props}>
      {children}
    </button>
  );
};

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'w-full min-h-[44px] rounded-lg border border-[#D3C9B7] bg-white px-3.5 py-2 text-sm text-[#1C1917] placeholder:text-[#78716C] focus:border-[#064E3B] focus:outline-none',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        'w-full min-h-[44px] rounded-lg border border-[#D3C9B7] bg-white px-3.5 py-2 text-sm text-[#1C1917] focus:border-[#064E3B] focus:outline-none',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  ),
);
Select.displayName = 'Select';

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        'w-full min-h-[88px] rounded-lg border border-[#D3C9B7] bg-white px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#78716C] focus:border-[#064E3B] focus:outline-none',
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = 'Textarea';

export const FieldError: React.FC<{ message?: string }> = ({ message }) => {
  if (!message) return null;
  return <p className="mt-1 text-xs font-medium text-[#B91C1C]">{message}</p>;
};

export type Tone = 'success' | 'warning' | 'danger' | 'neutral' | 'gold';

export const StatusChip: React.FC<{ tone: Tone; label: string }> = ({ tone, label }) => {
  const styles: Record<Tone, string> = {
    success: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
    warning: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
    danger: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
    gold: 'bg-[#FDF8EC] text-[#855B18] border-[#EBD8B0]',
    neutral: 'bg-[#F4F0E8] text-[#44403C] border-[#E5DFD3]',
  };
  const Icon =
    tone === 'success'
      ? CheckCircle2
      : tone === 'warning' || tone === 'gold'
        ? AlertTriangle
        : tone === 'danger'
          ? XCircle
          : Clock;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium whitespace-nowrap shrink-0',
        styles[tone],
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
};

export const ProgressBar: React.FC<{
  value: number;
  max: number;
  colorClass?: string;
  label?: string;
}> = ({ value, max, colorClass = 'bg-[#064E3B]', label }) => {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="w-full">
      {label && (
        <div className="mb-1 flex items-center justify-between text-xs text-[#57534E] tabular-nums">
          <span>{label}</span>
          <span>{pct}%</span>
        </div>
      )}
      <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFEAE0]">
        <div
          className={cn('h-full rounded-full transition-all duration-200', colorClass)}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}> = ({ open, onClose, title, subtitle, children, maxWidth = 'max-w-xl' }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        className={cn(
          'w-full max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-xl border border-[#E5DFD3] bg-white shadow-xl',
          maxWidth,
        )}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[#E5DFD3] bg-white px-5 py-4">
          <div>
            <h2 id="modal-title" className="text-base font-semibold text-[#1C1917]">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-xs text-[#57534E]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#57534E] hover:bg-[#F4F0E8] hover:text-[#1C1917]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
};

export const EmptyState: React.FC<{
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ icon: Icon, title, description, actionLabel, onAction }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-[#E5DFD3] bg-white px-6 py-12 text-center">
    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#F4F0E8] text-[#064E3B]">
      <Icon className="h-6 w-6" />
    </div>
    <h3 className="mt-4 text-base font-semibold text-[#1C1917]">{title}</h3>
    <p className="mt-1.5 max-w-md text-sm text-[#57534E]">{description}</p>
    {actionLabel && onAction && (
      <Button onClick={onAction} className="mt-5">
        {actionLabel}
      </Button>
    )}
  </div>
);

export const SkeletonDashboard: React.FC = () => (
  <div className="space-y-6 animate-pulse">
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="h-24 rounded-xl border border-[#E5DFD3] bg-white p-4">
          <div className="h-3 w-24 rounded bg-[#EFEAE0]" />
          <div className="mt-4 h-6 w-32 rounded bg-[#E5DFD3]" />
        </div>
      ))}
    </div>
    <div className="h-72 rounded-xl border border-[#E5DFD3] bg-white p-5" />
  </div>
);
