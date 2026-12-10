import React from 'react';
import { BrandLogo } from './BrandLogo';

export const Footer: React.FC = () => {
  return (
    <footer className="bg-[var(--bg-grouped)] text-[var(--ink-secondary)] border-t border-[var(--sep)] py-12">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          <div className="md:col-span-6 space-y-3">
            <BrandLogo />
            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed max-w-[46ch]">
              Plataforma web y aplicativo Android de última milla para operaciones de distribución
              en San Juan de Lurigancho y Lima Metropolitana.
            </p>
          </div>

          <div className="md:col-span-3 space-y-2 text-xs">
            <div className="font-semibold text-[var(--ink)]">Módulos</div>
            <ul className="space-y-2">
              <li>
                <a href="#torre" className="hover:text-[var(--ink)] transition-colors">
                  Torre de Control
                </a>
              </li>
              <li>
                <a href="#track/LT-1048" className="hover:text-[var(--ink)] transition-colors">
                  Seguimiento cliente (#track/LT-1048)
                </a>
              </li>
              <li>
                <a
                  href="./releases/LogiTrack-2.0.0-signed.apk"
                  download="LogiTrack-2.0.0-signed.apk"
                  className="hover:text-[var(--ink)] transition-colors"
                >
                  LogiTrack APK v2.0.0
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-2 text-xs">
            <div className="font-semibold text-[var(--ink)]">Estado del sistema</div>
            <p className="leading-relaxed">
              Estado compartido en vivo entre Torre Web, Repartidor y Cliente.
            </p>
            <p className="leading-relaxed text-[var(--orange)] font-medium">
              Bot WhatsApp Cloud API: Próximamente.
            </p>
          </div>
        </div>

        <div className="pt-6 border-t border-[var(--sep)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[var(--ink-tertiary)]">
          <span>LogiTrack 2.0 · Ruteo Clarke y Wright, DVRP y Cuadre COD</span>
          <span>Lima Metropolitana · Perú</span>
        </div>
      </div>
    </footer>
  );
};
