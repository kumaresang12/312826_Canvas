import { Link } from 'react-router-dom';

// Stub apps launcher landing — RIAI-3656 demo. Real implementation
// pulls from a platform app registry once available.
const APPS = [
  { name: 'Briefing', path: '/home', current: true },
  { name: 'Memory', path: '/home/memory', current: false },
  { name: 'Workflow', path: '/home/workflow', current: false },
];

export default function AppsPage() {
  return (
    <div
      className="min-h-screen bg-white px-8 py-12"
      style={{ fontFamily: 'Inter, sans-serif' }}
    >
      <div className="max-w-2xl mx-auto">
        <h1 className="text-3xl font-semibold text-ink-900 tracking-tight">Apps</h1>
        <p className="mt-2 text-sm text-ink-500">RIAI apps available in this workspace.</p>
        <ul className="mt-8 divide-y divide-ink-100 border border-ink-100 rounded-lg">
          {APPS.map((app) => (
            <li key={app.name}>
              <Link
                to={app.path}
                className="flex items-center justify-between px-4 py-3 hover:bg-ink-50 transition"
              >
                <span className="text-sm text-ink-900">{app.name}</span>
                {app.current && (
                  <span className="text-[11px] text-ink-500 uppercase tracking-wide">Current</span>
                )}
              </Link>
            </li>
          ))}
        </ul>
        <Link
          to="/home"
          className="mt-8 inline-block text-xs text-ink-600 hover:text-ink-900 underline underline-offset-4"
        >
          Back to home
        </Link>
      </div>
    </div>
  );
}
