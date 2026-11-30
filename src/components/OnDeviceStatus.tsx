import { useEffect, useState } from 'react'
import { Cpu } from 'lucide-react'
import { api } from '../services/api'
import type { OnDeviceStatus as Status } from '../types'

const labels: Record<Status, string> = {
  available: 'On-device AI (Gemini Nano) is ready',
  downloadable: 'On-device AI (Gemini Nano) is not downloaded yet',
  downloading: 'On-device AI (Gemini Nano) is downloading…',
  unavailable: 'On-device AI isn’t available in this browser: known merchants only, the rest stay uncategorized',
}

/** Shows Gemini Nano availability and lets the user start the download (must come from a click). */
export function OnDeviceStatus() {
  const [status, setStatus] = useState<Status | null>(null)
  const [pct, setPct] = useState<number | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let current = true
    api.onDeviceStatus().then((s) => { if (current) setStatus(s) }, () => { if (current) setStatus('unavailable') })
    return () => { current = false }
  }, [])

  async function download() {
    setError('')
    setPct(0)
    try {
      await api.startOnDeviceDownload(setPct)
      setStatus(await api.onDeviceStatus())
    } catch {
      setError('The download couldn’t start. Check chrome://on-device-internals and try again.')
    }
    setPct(null)
  }

  if (!status) return null
  return (
    <p className="statement-import__privacy text-muted" role="status" data-ondevice={status}>
      <Cpu size={14} aria-hidden="true" />
      <span>{pct !== null ? `Downloading Gemini Nano… ${pct}%` : labels[status]}</span>
      {status === 'downloadable' && pct === null && (
        <button type="button" className="text-accent" onClick={() => { void download() }}>Download</button>
      )}
      {error && <span role="alert">{error}</span>}
    </p>
  )
}
