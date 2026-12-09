import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { Loader2 } from 'lucide-react';

const buttonVariants = cva(
  'inline-flex items-center justify-center whitespace-nowrap rounded-buttons text-[13px] font-medium tracking-[-0.011em] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base disabled:pointer-events-none disabled:opacity-40 select-none cursor-pointer',
  {
    variants: {
      variant: {
        default:
          'bg-bg-brand text-bg-base font-[510] hover:brightness-95 active:scale-[0.98] shadow-sm',
        secondary:
          'border border-border-default bg-bg-surface text-fg-primary hover:bg-bg-surface/70 active:scale-[0.98]',
        // Ghost / Outline button (Hairline border)
        outline:
          'border border-border-default bg-transparent text-fg-secondary hover:bg-bg-surface hover:border-border-hover hover:text-fg-primary',
        // Pure text nav button
        ghost:
          'text-fg-secondary hover:bg-bg-surface hover:text-fg-primary',
        destructive:
          'bg-fg-error/15 border border-fg-error/30 text-fg-error hover:bg-fg-error/25',
        success:
          'bg-fg-success/15 border border-fg-success/30 text-fg-success hover:bg-fg-success/25',
      },
      size: {
        default: 'h-8 px-3.5 py-1.5',
        sm: 'h-7 rounded-badges px-2.5 text-[12px]',
        lg: 'h-10 rounded-buttons px-5 text-[14px]',
        icon: 'h-8 w-8 p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, isLoading, children, disabled, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(buttonVariants({ variant, size, className }))}
        disabled={disabled || isLoading}
        {...props}
      >
        {isLoading && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
        {children}
      </button>
    );
  }
);
Button.displayName = 'Button';
