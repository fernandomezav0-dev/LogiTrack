import React, { useState } from 'react';
import { Menu, X, Moon, Sun, ChevronRight } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useTheme } from '@/store/ThemeContext';

interface NavbarProps {
  onOpenTower: () => void;
  onOpenApkModal: () => void;
}

const NAV_LINKS = [
  { href: '#problema', label: 'Diagnóstico' },
  { href: '#capacidades', label: 'Capacidades' },
  { href: '#demo', label: 'Demo en vivo' },
  { href: '#planes', label: 'Planes' },
  { href: '#apk', label: 'Android APK' }
];

export const Navbar: React.FC<NavbarProps> = ({ onOpenTower, onOpenApkModal }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { isDark, toggleTheme } = useTheme();

  return (
    <header className="fixed top-0 inset-x-0 z-50 apple-glass border-b border-[var(--sep)]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
        <a
          href="#inicio"
          onClick={() => setMobileOpen(false)}
          className="inline-flex items-center rounded-lg"
          aria-label="LogiTrack inicio"
        >
          <BrandLogo />
        </a>

        <nav className="hidden lg:flex items-center gap-7" aria-label="Navegación principal">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-[13px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors duration-150"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            className="lt-btn-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--fill)] hover:bg-[var(--fill-hover)] text-[var(--ink)] cursor-pointer"
          >
            {isDark ? (
              <Sun className="w-3.5 h-3.5 text-[var(--orange-bright)]" aria-hidden="true" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-[var(--ink-secondary)]" aria-hidden="true" />
            )}
            <span>{isDark ? 'Modo claro' : 'Modo oscuro'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenApkModal}
            className="lt-btn-press hidden sm:inline-flex px-3 py-1.5 rounded-full text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent-tint)] cursor-pointer"
          >
            Descargar APK
          </button>

          <button
            type="button"
            onClick={onOpenTower}
            className="lt-btn-press hidden sm:inline-flex items-center gap-1 px-4 py-1.5 rounded-full text-xs font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] cursor-pointer"
          >
            Torre de Control
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-full text-[var(--ink)] bg-[var(--fill)] cursor-pointer"
            aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden apple-glass border-t border-[var(--sep)] px-5 pt-3 pb-6 space-y-4">
          <nav className="flex flex-col divide-y divide-[var(--sep)]" aria-label="Navegación móvil">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="py-3 text-[15px] font-medium text-[var(--ink)]"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenTower();
              }}
              className="lt-btn-press w-full inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-full text-sm font-semibold text-white bg-[var(--accent)]"
            >
              Abrir Torre de Control
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenApkModal();
              }}
              className="lt-btn-press w-full px-4 py-3 rounded-full text-sm font-medium text-[var(--ink)] bg-[var(--fill)]"
            >
              Descargar APK v2.0
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
