import { Link } from 'react-router-dom';

// Shared scaffold for Being-shell stub destinations (RIAI-3656 demo).
// Replaced by real pages once each surface is built out.
interface ComingSoonPageProps {
  title: string;
  description?: string;
}

export default function ComingSoonPage({ title, description }: ComingSoonPageProps) {
  return (
    <div
      className="min-h-screen flex items-center justify-center bg-white px-6"
      style={{ fontFamily: 'Inter, sans-serif' }}
    >
      <div className="text-center max-w-md">
        <h1 className="text-3xl font-semibold text-ink-900 tracking-tight">{title}</h1>
        <p className="mt-3 text-sm text-ink-500">{description ?? 'Coming soon.'}</p>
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
