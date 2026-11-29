import { Lock } from 'lucide-react'

export default function App() {
  return (
    <main className="min-h-screen flex items-center justify-center">
      <div className="rounded-xl bg-white p-10 shadow-sm border border-gray-200 text-center">
        <div className="flex items-center justify-center gap-2 text-accent-700">
          <Lock size={22} />
          <h1 className="text-2xl font-semibold">Artha</h1>
        </div>
        <p className="mt-2 text-gray-500">Scaffold ready. Screens come next.</p>
      </div>
    </main>
  )
}
