import type { ComponentPropsWithRef } from 'react'

type ButtonProps = ComponentPropsWithRef<'button'> & {
  variant?: 'primary' | 'secondary'
}

const variants = {
  primary: 'border-accent bg-accent text-on-accent hover:enabled:bg-accent/90',
  secondary: 'border-muted bg-surface text-ink hover:enabled:bg-accent/10',
}

export function Button({
  variant = 'primary',
  type = 'button',
  className = '',
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-control border px-4 font-sans text-sm font-semibold transition-colors enabled:cursor-pointer disabled:opacity-50 motion-reduce:transition-none ${variants[variant]} ${className}`}
    />
  )
}
