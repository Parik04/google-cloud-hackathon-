import type { ComponentPropsWithRef } from 'react'
import { Link } from 'react-router-dom'

type ButtonAppearance = {
  variant?: 'primary' | 'secondary'
}

type ButtonProps = ComponentPropsWithRef<'button'> & ButtonAppearance
type ButtonLinkProps = ComponentPropsWithRef<typeof Link> & ButtonAppearance

const baseClass = 'inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-control border px-4 font-sans text-sm font-semibold transition-colors motion-reduce:transition-none'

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
      className={`${baseClass} enabled:cursor-pointer disabled:opacity-50 ${variants[variant]} ${className}`}
    />
  )
}

export function ButtonLink({ variant = 'primary', className = '', ...props }: ButtonLinkProps) {
  return <Link {...props} className={`${baseClass} ${variants[variant]} ${className}`} />
}
