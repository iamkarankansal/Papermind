import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { clsx } from 'clsx';
import { useThemeStore } from '../store/themeStore';

/** Sun/moon button that flips between the light and dark theme. */
const ThemeToggle = ({ className }) => {
  const { theme, toggleTheme } = useThemeStore();
  const isDark = theme === 'dark';
  const label = isDark ? 'Switch to light theme' : 'Switch to dark theme';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={clsx(
        'flex items-center justify-center w-10 h-10 rounded-xl border border-line bg-surface text-ink-muted',
        'hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
        className,
      )}
    >
      <span className="relative w-4 h-4">
        <Sun className={clsx('w-4 h-4 absolute inset-0 transition-all duration-300', isDark ? 'opacity-0 -rotate-90 scale-50' : 'opacity-100 rotate-0 scale-100')} />
        <Moon className={clsx('w-4 h-4 absolute inset-0 transition-all duration-300', isDark ? 'opacity-100 rotate-0 scale-100' : 'opacity-0 rotate-90 scale-50')} />
      </span>
    </button>
  );
};

export default ThemeToggle;
