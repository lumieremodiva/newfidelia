import React, { useState, useRef, useEffect } from 'react';
import {
  format,
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  isSameMonth,
  isSameDay,
  addDays,
  parseISO,
  isValid,
  setYear,
  setMonth,
} from 'date-fns';
import { id } from 'date-fns/locale';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface SingleDatePickerProps {
  label?: string;
  value?: string; // 'YYYY-MM-DD'
  onChange: (dateStr: string) => void;
  placeholder?: string;
  className?: string;
  error?: string;
  helperText?: string;
  required?: boolean;
  disabled?: boolean;
  align?: 'left' | 'right';
  minYear?: number;
  maxYear?: number;
}

export const SingleDatePicker: React.FC<SingleDatePickerProps> = ({
  label,
  value,
  onChange,
  placeholder = 'Pilih tanggal...',
  className = '',
  error,
  helperText,
  required = false,
  disabled = false,
  align = 'left',
  minYear = 1940,
  maxYear = new Date().getFullYear() + 10,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  // Parse initial selected date
  const parsedDate = value && isValid(parseISO(value)) ? parseISO(value) : null;

  const [currentMonth, setCurrentMonth] = useState<Date>(() => {
    return parsedDate || new Date();
  });

  const containerRef = useRef<HTMLDivElement>(null);

  // Sync current calendar view if value changes
  useEffect(() => {
    if (value && isValid(parseISO(value))) {
      setCurrentMonth(parseISO(value));
    }
  }, [value]);

  // Click outside listener
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleSelectDay = (day: Date) => {
    const formatted = format(day, 'yyyy-MM-dd');
    onChange(formatted);
    setIsOpen(false);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
  };

  const handleToday = () => {
    const today = new Date();
    setCurrentMonth(today);
    onChange(format(today, 'yyyy-MM-dd'));
    setIsOpen(false);
  };

  const monthsList = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];

  // Year options generated in descending order
  const yearsList: number[] = [];
  for (let y = maxYear; y >= minYear; y--) {
    yearsList.push(y);
  }

  const renderHeader = () => {
    return (
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-100 bg-slate-50/50">
        <button
          type="button"
          onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
          className="p-1 rounded-lg hover:bg-slate-200/70 text-slate-600 transition-colors"
          title="Bulan Sebelumnya"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1.5">
          {/* Month Dropdown */}
          <select
            value={currentMonth.getMonth()}
            onChange={(e) => setCurrentMonth(setMonth(currentMonth, parseInt(e.target.value, 10)))}
            className="text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-md py-1 px-1.5 focus:outline-none focus:ring-1 focus:ring-brand-500 cursor-pointer"
          >
            {monthsList.map((m, idx) => (
              <option key={m} value={idx}>
                {m}
              </option>
            ))}
          </select>

          {/* Year Dropdown */}
          <select
            value={currentMonth.getFullYear()}
            onChange={(e) => setCurrentMonth(setYear(currentMonth, parseInt(e.target.value, 10)))}
            className="text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-md py-1 px-1.5 focus:outline-none focus:ring-1 focus:ring-brand-500 cursor-pointer"
          >
            {yearsList.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
          className="p-1 rounded-lg hover:bg-slate-200/70 text-slate-600 transition-colors"
          title="Bulan Berikutnya"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    );
  };

  const renderDaysOfWeek = () => {
    const days = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    return (
      <div className="grid grid-cols-7 gap-1 px-3 py-1.5 bg-slate-50 border-b border-slate-100 text-center">
        {days.map((day, idx) => (
          <span key={idx} className="text-[10px] font-bold text-slate-500">
            {day}
          </span>
        ))}
      </div>
    );
  };

  const renderCells = () => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(monthStart);
    const startDateCal = startOfWeek(monthStart, { weekStartsOn: 0 });
    const endDateCal = endOfWeek(monthEnd, { weekStartsOn: 0 });

    const rows = [];
    let days = [];
    let day = startDateCal;

    while (day <= endDateCal) {
      for (let i = 0; i < 7; i++) {
        const cloneDay = day;
        const isCurrentMonth = isSameMonth(cloneDay, monthStart);
        const isSelected = parsedDate ? isSameDay(cloneDay, parsedDate) : false;
        const isTodayDate = isSameDay(cloneDay, new Date());

        days.push(
          <div
            key={cloneDay.toISOString()}
            onClick={() => handleSelectDay(cloneDay)}
            className={`
              relative h-8 flex items-center justify-center text-xs font-medium cursor-pointer rounded-lg transition-all select-none
              ${!isCurrentMonth ? 'text-slate-300' : 'text-slate-700 hover:bg-brand-50 hover:text-brand-700'}
              ${isSelected ? 'bg-brand-600 text-white font-bold shadow-xs hover:bg-brand-700 hover:text-white' : ''}
              ${isTodayDate && !isSelected ? 'border border-brand-500 text-brand-600 font-bold' : ''}
            `}
          >
            <span>{format(cloneDay, 'd')}</span>
          </div>
        );
        day = addDays(day, 1);
      }
      rows.push(
        <div key={day.toISOString()} className="grid grid-cols-7 gap-1 my-0.5">
          {days}
        </div>
      );
      days = [];
    }
    return <div className="p-2">{rows}</div>;
  };

  const displayDateText = () => {
    if (!parsedDate) return '';
    return format(parsedDate, 'dd MMMM yyyy', { locale: id });
  };

  return (
    <div className={twMerge('w-full space-y-1 relative', className)} ref={containerRef}>
      {label && (
        <label className="block text-xs font-semibold text-slate-700">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}

      {/* Trigger Input-like Button */}
      <div
        onClick={() => !disabled && setIsOpen(!isOpen)}
        className={twMerge(
          clsx(
            'flex items-center justify-between w-full rounded-lg border text-sm transition-all py-2 px-3 cursor-pointer select-none bg-white shadow-xs',
            disabled ? 'bg-slate-50 text-slate-400 cursor-not-allowed border-slate-200' : '',
            error
              ? 'border-rose-400 focus:border-rose-500 text-rose-900 bg-rose-50/20'
              : isOpen
              ? 'border-brand-500 ring-2 ring-brand-100'
              : 'border-slate-300 hover:border-slate-400'
          )
        )}
      >
        <div className="flex items-center gap-2 overflow-hidden">
          <CalendarIcon className={clsx('w-4 h-4 shrink-0', parsedDate ? 'text-brand-600' : 'text-slate-400')} />
          {parsedDate ? (
            <span className="text-slate-800 font-medium truncate text-xs sm:text-sm">{displayDateText()}</span>
          ) : (
            <span className="text-slate-400 text-xs sm:text-sm">{placeholder}</span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0 ml-1">
          {parsedDate && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              title="Hapus Tanggal"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}
      {helperText && !error && <p className="text-xs text-slate-500">{helperText}</p>}

      {/* Calendar Popover */}
      {isOpen && !disabled && (
        <div
          className={twMerge(
            clsx(
              'absolute top-full mt-1 z-[100] bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden w-[290px] animate-in fade-in slide-in-from-top-2 duration-150',
              align === 'right' ? 'right-0' : 'left-0'
            )
          )}
        >
          {renderHeader()}
          {renderDaysOfWeek()}
          {renderCells()}

          {/* Quick Actions Footer */}
          <div className="p-2 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={handleToday}
              className="text-brand-600 hover:text-brand-800 font-semibold px-2 py-1 rounded hover:bg-brand-50 transition-colors"
            >
              Hari Ini
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-slate-500 hover:text-slate-700 px-2.5 py-1 rounded hover:bg-slate-200/50 transition-colors font-medium"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
