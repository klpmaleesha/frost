'use client';
import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Slot } from 'radix-ui';
import { LoaderCircle } from 'lucide-react';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  loading?: boolean;
  asChild?: boolean;
}
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant = 'primary', size = 'md', loading = false, asChild, className = '', children, disabled, onClickCapture,onKeyDownCapture,tabIndex,...props }, ref) {
  const Component = asChild ? Slot.Root : 'button';
  const inactive=disabled||loading,blocked=inactive||props['aria-disabled']===true||props['aria-disabled']==='true';
  return <Component ref={ref} type={asChild?undefined:'button'} className={`av-button av-button--${variant} av-button--${size} ${className}`} {...props} disabled={asChild?undefined:inactive} aria-disabled={blocked?true:props['aria-disabled']} aria-busy={loading||props['aria-busy']||undefined} tabIndex={asChild&&inactive?-1:tabIndex} onClickCapture={event=>{if(blocked){event.preventDefault();event.stopPropagation();return}onClickCapture?.(event)}} onKeyDownCapture={event=>{if(blocked&&(event.key==='Enter'||event.key===' ')){event.preventDefault();event.stopPropagation();return}onKeyDownCapture?.(event)}}>{asChild ? children : <>{loading && <LoaderCircle size={16} className="av-spin" aria-hidden="true"/>}{children}</>}</Component>;
});
