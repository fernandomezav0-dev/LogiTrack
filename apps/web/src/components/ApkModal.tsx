import React, { useEffect } from 'react';
import { X, Download, ShieldCheck, Smartphone, CheckCircle2 } from 'lucide-react';

interface ApkModalProps {
  open: boolean;
  onClose: () => void;
}

export const ApkModal: React.FC<ApkModalProps> = ({ open, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center sm:p-4 bg-[var(--scrim)] backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="apk-modal-title"
      onClick={onClose}
    >
      <div
        className="anim-modal-in w-full max-w-md bg-[var(--surface)] text-[var(--ink)] rounded-t-[26px] sm:rounded-[24px] overflow-hidden shadow-[var(--shadow-float)] p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-[12px] bg-[var(--accent)] text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <h2 id="apk-modal-title" className="font-display text-xl font-semibold text-[var(--ink)]">
                LogiTrack APK 2.0
              </h2>
              <p className="text-xs text-[var(--ink-secondary)]">Compilación firmada para Android</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[var(--ink-secondary)] bg-[var(--fill)] hover:bg-[var(--fill-hover)] hover:text-[var(--ink)] cursor-pointer shrink-0"
            aria-label="Cerrar ventana"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
          Comparte el motor Clarke y Wright, las teselas locales de Lima y los tres perfiles
          operativos desde el teléfono.
        </p>

        <div className="rounded-[16px] bg-[var(--surface-subtle)] divide-y divide-[var(--sep)] text-xs overflow-hidden">
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-[var(--ink-secondary)]">Archivo</span>
            <span className="font-mono-data font-medium text-[var(--ink)] text-right break-all">
              LogiTrack-2.0.0-signed.apk
            </span>
          </div>
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-[var(--ink-secondary)]">Compatibilidad</span>
            <span className="font-mono-data font-medium text-[var(--ink)] text-right">
              Android 8.0 a 15
            </span>
          </div>
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-[var(--ink-secondary)]">Firma digital</span>
            <span className="inline-flex items-center gap-1 font-medium text-[var(--green)]">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Release v2 / v3
            </span>
          </div>
        </div>

        <ol className="space-y-2.5 text-sm text-[var(--ink)]">
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[var(--green)] shrink-0 mt-0.5" aria-hidden="true" />
            <span>Descarga el instalador directamente en el teléfono del gestor o conductor.</span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[var(--green)] shrink-0 mt-0.5" aria-hidden="true" />
            <span>Autoriza orígenes externos desde el navegador Android para completar la instalación.</span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[var(--green)] shrink-0 mt-0.5" aria-hidden="true" />
            <span>Cambia entre Jefe, Repartidor y Cliente o ajusta el modo oscuro desde Ajustes.</span>
          </li>
        </ol>

        <div className="flex flex-col gap-2 pt-1">
          <a
            href="./releases/LogiTrack-2.0.0-signed.apk"
            download="LogiTrack-2.0.0-signed.apk"
            className="lt-btn-press w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)]"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Descargar APK firmado
          </a>
          <button
            type="button"
            onClick={onClose}
            className="lt-btn-press w-full px-5 py-2.5 rounded-full text-sm font-medium text-[var(--ink-secondary)] hover:bg-[var(--fill)] cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
