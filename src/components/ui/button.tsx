import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cx } from './tone';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'md' | 'sm';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-white hover:bg-accent-hover border border-accent',
  secondary: 'bg-surface text-ink-primary border border-border-default hover:border-border-strong hover:bg-row-hover',
  ghost: 'bg-transparent text-ink-secondary border border-transparent hover:bg-row-hover hover:text-ink-primary',
  danger: 'bg-surface text-crit-ink border border-crit-border hover:bg-crit-bg',
};
const SIZES: Record<Size, string> = { md: 'h-9 px-3.5 text-[13.5px]', sm: 'h-8 px-2.5 text-[13px]' };

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }>(
  function Button({ variant = 'secondary', size = 'md', className, type = 'button', ...props }, ref) {
    return (
      <button
        ref={ref}
        type={type}
        className={cx(
          'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] font-medium leading-[1.45] transition-colors duration-[120ms] disabled:cursor-not-allowed disabled:opacity-55',
          VARIANTS[variant],
          SIZES[size],
          className,
        )}
        {...props}
      />
    );
  },
);
