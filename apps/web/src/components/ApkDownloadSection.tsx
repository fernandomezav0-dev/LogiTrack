import React from 'react';
import { Download, Smartphone, ShieldCheck, WifiOff, Cpu } from 'lucide-react';

interface ApkDownloadSectionProps {
  onOpenApkModal: () => void;
}

export const ApkDownloadSection: React.FC<ApkDownloadSectionProps> = ({ onOpenApkModal }) => {
  return (
    <section id="apk" className="pb-20 lg:pb-24 bg-[var(--bg-grouped)] text-[var(--ink)]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="apple-card rounded-[28px] p-7 sm:p-10 lg:p-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-5">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
                LogiTrack para Android
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--ink)]">
                APK v2.0 listo para operar en ruta.
              </h2>
              <p className="text-[var(--ink-secondary)] text-base leading-relaxed max-w-[50ch]">
                Empaqueta el mismo motor Clarke y Wright, 110 teselas locales de San Juan de
                Lurigancho y sincronización con la Torre de Control para trabajar incluso con
                cobertura irregular.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="./releases/LogiTrack-2.0.0-signed.apk"
                  download="LogiTrack-2.0.0-signed.apk"
                  className="lt-btn-press inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  Descargar APK firmado
                </a>
                <button
                  type="button"
                  onClick={onOpenApkModal}
                  className="lt-btn-press px-5 py-3 rounded-full text-sm font-medium text-[var(--ink)] bg-[var(--fill)] hover:bg-[var(--fill-hover)] cursor-pointer"
                >
                  Guía de instalación
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-[20px] bg-[var(--surface-subtle)] divide-y divide-[var(--sep)] overflow-hidden">
              <div className="p-4 flex items-start gap-3.5">
                <span className="w-8 h-8 rounded-[8px] bg-[#007AFF] text-white flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <div className="text-sm font-semibold text-[var(--ink)]">
                    Android 8.0 a 15 (API 26 a 35)
                  </div>
                  <div className="text-xs text-[var(--ink-secondary)] mt-0.5">
                    Menú compacto de Ajustes, modo oscuro y gestos deslizable en una mano.
                  </div>
                </div>
              </div>

              <div className="p-4 flex items-start gap-3.5">
                <span className="w-8 h-8 rounded-[8px] bg-[#34C759] text-white flex items-center justify-center shrink-0">
                  <WifiOff className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <div className="text-sm font-semibold text-[var(--ink)]">
                    Cartografía híbrida de Lima
                  </div>
                  <div className="text-xs text-[var(--ink-secondary)] mt-0.5">
                    110 teselas empaquetadas de SJL y Lima Moderna más detalle OpenStreetMap.
                  </div>
                </div>
              </div>

              <div className="p-4 flex items-start gap-3.5">
                <span className="w-8 h-8 rounded-[8px] bg-[#5856D6] text-white flex items-center justify-center shrink-0">
                  <Cpu className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <div className="text-sm font-semibold text-[var(--ink)]">
                    Núcleo compartido Web y APK
                  </div>
                  <div className="text-xs text-[var(--ink-secondary)] mt-0.5">
                    Mismo algoritmo CWS, validación de capacidad y cuadre en soles.
                  </div>
                </div>
              </div>

              <div className="p-4 flex items-start gap-3.5">
                <span className="w-8 h-8 rounded-[8px] bg-[#8E8E93] text-white flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <div className="text-sm font-semibold text-[var(--ink)]">
                    Paquete firmado v2/v3
                  </div>
                  <div className="font-mono-data text-xs text-[var(--ink-secondary)] mt-0.5">
                    LogiTrack-2.0.0-signed.apk
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
