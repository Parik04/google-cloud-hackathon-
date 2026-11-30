export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`font-display text-4xl leading-none font-bold tracking-tight text-ink ${className}`}>
      artha<span className="text-wordmark-period">.</span>
    </span>
  )
}
