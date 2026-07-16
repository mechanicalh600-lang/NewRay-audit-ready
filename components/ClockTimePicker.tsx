import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Clock } from 'lucide-react';

interface Props {
  value: string;
  onChange: (time: string) => void;
  label?: string;
  error?: string;
}

const PANEL_WIDTH = 272;
const PANEL_EST_HEIGHT = 340;

export const ClockTimePicker: React.FC<Props> = ({ value, onChange, label, error }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [view, setView] = useState<'HOURS' | 'MINUTES'>('HOURS');
  const wrapperRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelStyle, setPanelStyle] = useState<React.CSSProperties>({});

  const [tempHour, setTempHour] = useState('00');
  const [tempMinute, setTempMinute] = useState('00');

  const updatePanelPosition = useCallback(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const panelW = Math.min(PANEL_WIDTH, window.innerWidth - 16);
    const isRtl = document.documentElement.dir === 'rtl';
    let left = isRtl ? rect.right - panelW : rect.left;
    left = Math.max(8, Math.min(left, window.innerWidth - panelW - 8));
    let top = rect.bottom + 8;
    if (top + PANEL_EST_HEIGHT > window.innerHeight - 8) {
      top = Math.max(8, rect.top - PANEL_EST_HEIGHT - 8);
    }
    setPanelStyle({
      position: 'fixed',
      top,
      left,
      width: panelW,
      zIndex: 9999,
    });
  }, []);

  useEffect(() => {
    if (value && value.includes(':')) {
      const [h, m] = value.split(':');
      setTempHour(h);
      setTempMinute(m);
    }
  }, [value, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    updatePanelPosition();
    const onScrollOrResize = () => updatePanelPosition();
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [isOpen, updatePanelPosition]);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (wrapperRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const handleHourClick = (h: string) => {
    setTempHour(h);
    setView('MINUTES');
  };

  const handleMinuteClick = (m: string) => {
    setTempMinute(m);
    onChange(`${tempHour}:${m}`);
    setIsOpen(false);
    setView('HOURS');
  };

  const getStyle = (index: number, total: number, radius: number) => {
    const angle = (index * (360 / total)) - 90;
    const x = radius * Math.cos((angle * Math.PI) / 180);
    const y = radius * Math.sin((angle * Math.PI) / 180);
    return { transform: `translate(${x}px, ${y}px)` };
  };

  const [isCompact, setIsCompact] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const onChange = () => setIsCompact(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const outerRadius = isCompact ? 62 : 85;
  const innerRadius = isCompact ? 36 : 50;
  const minuteRadius = isCompact ? 58 : 80;
  const hoursOuter = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
  const hoursInner = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const minutes = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

  const panel = isOpen ? (
    <div
      ref={panelRef}
      style={panelStyle}
      className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-100 dark:border-gray-600 p-3 sm:p-4 animate-fadeIn flex flex-col items-center max-h-[min(340px,calc(100vh-1rem))] overflow-y-auto"
    >
      <div className="flex items-center justify-center gap-1 mb-4 sm:mb-6 text-3xl sm:text-4xl font-bold text-gray-700 dark:text-white" dir="ltr">
        <button
          type="button"
          onClick={() => setView('HOURS')}
          className={`p-1 rounded ${view === 'HOURS' ? 'text-primary' : 'text-gray-300 dark:text-gray-600'}`}
        >
          {tempHour}
        </button>
        <span className="text-gray-300 pb-2">:</span>
        <button
          type="button"
          onClick={() => setView('MINUTES')}
          className={`p-1 rounded ${view === 'MINUTES' ? 'text-primary' : 'text-gray-300 dark:text-gray-600'}`}
        >
          {tempMinute}
        </button>
      </div>

      <div className="relative w-36 h-36 sm:w-48 sm:h-48 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center mb-3 sm:mb-4 shrink-0">
        <div className="absolute w-1 h-1 bg-primary rounded-full z-10" />

        {view === 'HOURS' && (
          <>
            {hoursOuter.map((h, i) => {
              const display = h === 12 ? '00' : h;
              const valStr = String(display).padStart(2, '0');
              const isSelected = tempHour === valStr;
              const radius = outerRadius;
              return (
                <button
                  key={`out-${h}`}
                  type="button"
                  onClick={() => handleHourClick(valStr)}
                  style={getStyle(i, 12, radius)}
                  className={`absolute w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs sm:text-sm font-medium transition-all
                    ${isSelected ? 'bg-primary text-white scale-110 shadow-lg z-20' : 'text-gray-500 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'}
                  `}
                >
                  {display}
                </button>
              );
            })}
            {hoursInner.map((h, i) => {
              const valStr = String(h).padStart(2, '0');
              const isSelected = tempHour === valStr;
              const radius = innerRadius;
              return (
                <button
                  key={`in-${h}`}
                  type="button"
                  onClick={() => handleHourClick(valStr)}
                  style={getStyle(i, 12, radius)}
                  className={`absolute w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-[10px] sm:text-xs font-medium transition-all
                    ${isSelected ? 'bg-primary text-white scale-110 shadow-lg z-20' : 'text-gray-400 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600'}
                  `}
                >
                  {h === 12 ? '12' : h}
                </button>
              );
            })}
          </>
        )}

        {view === 'MINUTES' && (
          <>
            {minutes.map((m, i) => {
              const valStr = String(m).padStart(2, '0');
              const isSelected = tempMinute === valStr;
              const radius = minuteRadius;
              return (
                <button
                  key={`m-${m}`}
                  type="button"
                  onClick={() => handleMinuteClick(valStr)}
                  style={getStyle(i, 12, radius)}
                  className={`absolute w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs sm:text-sm font-medium transition-all
                    ${isSelected ? 'bg-primary text-white scale-110 shadow-lg z-20' : 'text-gray-500 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'}
                  `}
                >
                  {valStr}
                </button>
              );
            })}
            <div className="absolute w-2 h-2 bg-gray-300 rounded-full" />
          </>
        )}
      </div>

      <div className="text-xs text-gray-400 text-center">
        {view === 'HOURS' ? 'ساعت را انتخاب کنید' : 'دقیقه را انتخاب کنید'}
      </div>
    </div>
  ) : null;

  return (
    <div className="relative min-w-0 w-full" ref={wrapperRef}>
      {label && (
        <label className="block text-xs font-medium mb-1.5 text-gray-700 dark:text-gray-300 truncate">
          {label}
        </label>
      )}

      <button
        type="button"
        onClick={() => {
          setIsOpen(prev => !prev);
          if (!isOpen) updatePanelPosition();
        }}
        className={`w-full min-h-[2.75rem] h-11 flex items-center justify-between gap-2 px-3 sm:px-4 py-2 bg-white dark:bg-gray-700 rounded-xl border transition-all
        ${error ? 'border-red-500 text-red-500' : isOpen ? 'ring-2 ring-primary/20 border-primary shadow-sm' : 'border-gray-200 dark:border-gray-600 hover:border-primary/50'}
        `}
      >
        <span
          className={`font-mono text-base sm:text-lg tracking-wider truncate min-w-0 ${
            !value ? 'text-gray-400 font-sans text-sm tracking-normal' : 'text-gray-800 dark:text-gray-100'
          }`}
          dir="ltr"
        >
          {value || '--:--'}
        </span>
        <Clock className="w-4 h-4 sm:w-5 sm:h-5 text-gray-400 shrink-0" />
      </button>
      {error && <p className="text-xs text-red-500 mt-1">{error}</p>}

      {typeof document !== 'undefined' && panel && createPortal(panel, document.body)}
    </div>
  );
};
