import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center rounded-badges px-1.5 py-0 text-[12px] font-normal tracking-[-0.010em] transition-colors select-none',
  {
    variants: {
      variant: {
        default:
          'bg-bg-surface text-fg-secondary border border-border-default',
        secondary:
          'bg-bg-surface/70 text-fg-muted border border-border-default',
        success:
          'bg-bg-success text-fg-success border border-fg-success/40',
        warning:
          'bg-bg-warning text-fg-warning border border-fg-warning/40',
        destructive:
          'bg-bg-error text-fg-error border border-fg-error/40',
        info:
          'bg-signal-teal/10 text-signal-teal border border-signal-teal/40',
        outline:
          'bg-transparent text-fg-muted border border-border-default',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}
