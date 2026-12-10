import React, { useRef, useState } from 'react';
import { ChevronsRight, Check } from 'lucide-react';

interface SwipeActionButtonProps {
  label: string;
  accessibleLabel: string;
  onConfirm: () => void;
  disabled?: boolean;
  dark?: boolean;
}

export const SwipeActionButton: React.FC<SwipeActionButtonProps> = ({
  label,
  accessibleLabel,
  onConfirm,
  disabled = false,
  dark = true
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [confirmedFlash, setConfirmedFlash] = useState(false);
  const startXRef = useRef(0);
  const maxTravelRef = useRef(180);

  const triggerConfirm = () => {
    if (disabled) return;
    setConfirmedFlash(true);
    onConfirm();
    window.setTimeout(() => {
      setConfirmedFlash(false);
      setDragX(0);
    }, 360);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    const track = trackRef.current;
    if (!track) return;
    maxTravelRef.current = Math.max(120, track.clientWidth - 56);
    startXRef.current = e.clientX - dragX;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || disabled) return;
    const next = Math.min(maxTravelRef.current, Math.max(0, e.clientX - startXRef.current));
    setDragX(next);
  };

  const handlePointerUp = () => {
    if (!dragging) return;
    setDragging(false);
    if (dragX >= maxTravelRef.current * 0.72) {
      setDragX(maxTravelRef.current);
      triggerConfirm();
    } else {
      setDragX(0);
    }
  };

  return (
    <div className="space-y-2">
      <div
        ref={trackRef}
        className={`relative h-[52px] rounded-full overflow-hidden select-none ${
          disabled
            ? dark
              ? 'bg-[#2C2C2E] opacity-55'
              : 'bg-[#E5E5EA] opacity-55'
            : dark
              ? 'bg-[#2C2C2E]'
              : 'bg-[var(--fill)]'
        }`}
        style={{ touchAction: 'pan-y' }}
      >
        <div
          className="absolute inset-y-0 left-0 bg-[#34C759]/25 pointer-events-none rounded-full"
          style={{
            width: `${dragX + 52}px`,
            transition: dragging ? 'none' : 'width 200ms cubic-bezier(0.23, 1, 0.32, 1)'
          }}
        />

        <div
          className={`absolute inset-0 flex items-center justify-center pl-12 pr-4 text-xs font-semibold pointer-events-none ${
            dark ? 'text-[#F5F5F7]' : 'text-[#1D1D1F]'
          }`}
        >
          {confirmedFlash ? 'Confirmado' : label}
        </div>

        <div
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label={accessibleLabel}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round((dragX / Math.max(1, maxTravelRef.current)) * 100)}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              triggerConfirm();
            }
          }}
          className={`absolute top-1 left-1 w-11 h-11 rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing shadow-md transition-colors ${
            confirmedFlash ? 'bg-[#34C759] text-white' : 'bg-[#0071E3] text-white'
          }`}
          style={{
            touchAction: 'none',
            transform: `translateX(${dragX}px)`,
            transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.23, 1, 0.32, 1)'
          }}
        >
          {confirmedFlash ? (
            <Check className="w-5 h-5" aria-hidden="true" />
          ) : (
            <ChevronsRight className="w-5 h-5" aria-hidden="true" />
          )}
        </div>
      </div>

      <button
        type="button"
        disabled={disabled}
        onClick={triggerConfirm}
        className={`w-full py-2 px-3 rounded-full text-xs font-medium transition-colors duration-150 cursor-pointer disabled:opacity-50 ${
          dark
            ? 'text-[#0A84FF] hover:bg-white/10'
            : 'text-[var(--accent)] hover:bg-[var(--fill)]'
        }`}
      >
        {accessibleLabel}
      </button>
    </div>
  );
};
