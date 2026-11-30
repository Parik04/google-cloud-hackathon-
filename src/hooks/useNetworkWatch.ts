import { useEffect, useState } from 'react'

/**
 * Counts requests this page makes to OTHER servers while `active` is true, using the browser's own
 * Resource Timing log (independent of Artha's code). Same-origin app files (scripts, styles) are excluded.
 */
export function useNetworkWatch(active: boolean) {
  const [hosts, setHosts] = useState<string[]>([])
  const [supported] = useState(() => typeof PerformanceObserver !== 'undefined'
    && PerformanceObserver.supportedEntryTypes?.includes('resource'))

  useEffect(() => {
    if (!active || !supported) return
    const observer = new PerformanceObserver((list) => {
      const external = list.getEntries()
        .map((entry) => { try { return new URL(entry.name) } catch { return null } })
        .filter((url): url is URL => !!url && url.origin !== location.origin && /^https?:$/.test(url.protocol))
        .map((url) => url.host)
      if (external.length) setHosts((previous) => [...previous, ...external])
    })
    observer.observe({ type: 'resource', buffered: false })
    return () => observer.disconnect()
  }, [active, supported])

  return { supported, count: hosts.length, hosts: [...new Set(hosts)] }
}
