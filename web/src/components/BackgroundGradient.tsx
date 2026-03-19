import { useTheme } from '../contexts/ThemeProvider';
import { img } from '../utils/assets';

export function BackgroundGradient() {
  const { mode } = useTheme();

  return (
    <div
      className="app-shell__bg-gradient absolute inset-0 overflow-hidden pointer-events-none"
      aria-hidden="true"
    >
      <img
        src={mode === 'dark' ? img('bg-home-gradient-dark.svg') : img('bg-home-gradient.svg')}
        alt=""
        className="absolute w-full h-full object-cover"
      />
    </div>
  );
}
