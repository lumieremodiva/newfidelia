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
  isWithinInterval,
  isBefore,
  parseISO,
  startOfDay,
  endOfDay,
  subDays,
} from 'date-fns';
import { id } from 'date-fns/locale';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';

export interface DateRange {
  startDate: string; // 'YYYY-MM-DD'
  endDate: string; // 'YYYY-MM-DD'
}

interface DateRangePickerProps {
  value: DateRange;
  onChange: (range: DateRange) => void;
  placeholder?: string;
  className?: string;
  align?: 'left' | 'right';
  minDate?: string;
  maxDate?: string;
}

export const DateRangePicker: React.FC<DateRangePickerProps> = ({
  value,
  onChange,
  placeholder = 'Pilih rentang tanggal',
  className = '',
  align = 'right',
  minDate,
  maxDate,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [currentMonth, setCurrentMonth] = useState<Date>(() => {
    return value.startDate ? parseISO(value.startDate) : new Date();
  });
  
  // Selection internal state: picking start or end
  const [rangeStart, setRangeStart] = useState<Date | null>(() => {
    return value.startDate ? parseISO(value.startDate) : null;
  });
  const [rangeEnd, setRangeEnd] = useState<Date | null>(() => {
    return value.endDate ? parseISO(value.endDate) : null;
  });
  const [hoverDate, setHoverDate] = useState<Date | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);

  // Sync internal state when external value changes or popover opens
  useEffect(() => {
    if (value.startDate) {
      setRangeStart(parseISO(value.startDate));
      setCurrentMonth(parseISO(value.startDate));
    }
    if (value.endDate) {
      setRangeEnd(parseISO(value.endDate));
    }
  }, [value, isOpen]);

  // Click outside listener to close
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

  const isDateDisabled = (day: Date) => {
    const key = format(day, 'yyyy-MM-dd');
    return Boolean((minDate && key < minDate) || (maxDate && key > maxDate));
  };

  const handleDateClick = (day: Date) => {
    if (isDateDisabled(day)) return;
    if (!rangeStart || (rangeStart && rangeEnd)) {
      // First click: select start date, clear end, waiting for 2nd click
      setRangeStart(day);
      setRangeEnd(null);
    } else if (rangeStart && !rangeEnd) {
      // Second click: determine start & end, auto apply and close popover
      let finalStart = rangeStart;
      let finalEnd = day;
      if (isBefore(day, rangeStart)) {
        finalStart = day;
        finalEnd = rangeStart;
      }
      setRangeStart(finalStart);
      setRangeEnd(finalEnd);
      onChange({
        startDate: format(finalStart, 'yyyy-MM-dd'),
        endDate: format(finalEnd, 'yyyy-MM-dd'),
      });
      setIsOpen(false);
    }
  };

  const handleQuickPreset = (type: 'today' | 'yesterday' | 'last7' | 'thisMonth') => {
    const today = maxDate ? parseISO(maxDate) : new Date();
    let s = today;
    let e = today;

    if (type === 'yesterday') {
      s = subDays(today, 1);
      e = subDays(today, 1);
    } else if (type === 'last7') {
      s = subDays(today, 6);
      e = today;
    } else if (type === 'thisMonth') {
      s = startOfMonth(today);
      e = endOfMonth(today);
    }

    if (minDate && format(s, 'yyyy-MM-dd') < minDate) s = parseISO(minDate);
    if (maxDate && format(e, 'yyyy-MM-dd') > maxDate) e = parseISO(maxDate);
    if (isBefore(e, s)) return;
    setRangeStart(s);
    setRangeEnd(e);
    setCurrentMonth(s);
    
    onChange({
      startDate: format(s, 'yyyy-MM-dd'),
      endDate: format(e, 'yyyy-MM-dd'),
    });
    setIsOpen(false);
  };

  const renderHeader = () => {
    return (
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-100">
        <button
          type="button"
          onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-xs font-bold text-slate-800 capitalize">
          {format(currentMonth, 'MMMM yyyy', { locale: id })}
        </span>
        <button
          type="button"
          onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 transition-colors"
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

    // Active range boundary calculation
    let effectiveStart = rangeStart;
    let effectiveEnd = rangeEnd;
    if (rangeStart && !rangeEnd && hoverDate) {
      if (isBefore(hoverDate, rangeStart)) {
        effectiveStart = hoverDate;
        effectiveEnd = rangeStart;
      } else {
        effectiveStart = rangeStart;
        effectiveEnd = hoverDate;
      }
    }

    while (day <= endDateCal) {
      for (let i = 0; i < 7; i++) {
        const cloneDay = day;
        const disabled = isDateDisabled(cloneDay);
        const isCurrentMonth = isSameMonth(cloneDay, monthStart);
        const isStart = rangeStart && isSameDay(cloneDay, rangeStart);
        const isEnd = (rangeEnd && isSameDay(cloneDay, rangeEnd)) || (!rangeEnd && hoverDate && isSameDay(cloneDay, hoverDate));
        
        let isInRange = false;
        if (effectiveStart && effectiveEnd) {
          isInRange = isWithinInterval(cloneDay, {
            start: startOfDay(effectiveStart),
            end: endOfDay(effectiveEnd),
          });
        }

        const isTodayDate = isSameDay(cloneDay, new Date());

        days.push(
          <button
            type="button"
            disabled={disabled}
            key={cloneDay.toISOString()}
            onClick={() => handleDateClick(cloneDay)}
            onMouseEnter={() => {
              if (!disabled && rangeStart && !rangeEnd) {
                setHoverDate(cloneDay);
              }
            }}
            className={`
              relative h-8 flex items-center justify-center text-xs font-medium cursor-pointer transition-all select-none disabled:cursor-not-allowed disabled:opacity-30
              ${!isCurrentMonth ? 'text-slate-300' : 'text-slate-700 hover:text-slate-900'}
              ${isInRange && !isStart && !isEnd ? 'bg-brand-50 text-brand-700 font-semibold' : ''}
              ${isStart ? 'bg-brand-600 text-white rounded-l-lg font-bold shadow-sm z-10' : ''}
              ${isEnd ? 'bg-brand-600 text-white rounded-r-lg font-bold shadow-sm z-10' : ''}
              ${isStart && isEnd ? 'rounded-lg' : ''}
            `}
          >
            <span className={`relative z-20 ${isTodayDate && !isStart && !isEnd ? 'underline underline-offset-2 text-brand-600 font-bold' : ''}`}>
              {format(cloneDay, 'd')}
            </span>
          </button>
        );
        day = addDays(day, 1);
      }
      rows.push(
        <div key={day.toISOString()} className="grid grid-cols-7 gap-y-1 my-0.5">
          {days}
        </div>
      );
      days = [];
    }
    return <div className="p-2">{rows}</div>;
  };

  // Formatted trigger label
  const formattedLabel = () => {
    if (!value.startDate) return placeholder;
    const startObj = parseISO(value.startDate);
    const startStr = format(startObj, 'd MMM yyyy', { locale: id });
    if (!value.endDate || value.startDate === value.endDate) {
      return startStr;
    }
    const endObj = parseISO(value.endDate);
    const endStr = format(endObj, 'd MMM yyyy', { locale: id });
    return `${startStr} - ${endStr}`;
  };

  return (
    <div className={`relative inline-block ${className}`} ref={containerRef}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-1.5 bg-slate-50 hover:bg-slate-100/80 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 transition-all shadow-2xs hover:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
      >
        <CalendarIcon className="w-4 h-4 text-brand-700 shrink-0" />
        <span>{formattedLabel()}</span>
      </button>

      {/* Popover Dropdown */}
      {isOpen && (
        <div
          className={`absolute top-full mt-2 z-[100] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden w-[310px] max-w-[calc(100vw-3rem)] animate-in fade-in slide-in-from-top-2 duration-150 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {/* Quick Presets */}
          <div className="flex items-center gap-1.5 p-2 bg-slate-50/80 border-b border-slate-100 overflow-x-auto text-[11px]">
            <button
              type="button"
              onClick={() => handleQuickPreset('today')}
              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-medium hover:bg-brand-50 hover:text-brand-600 hover:border-brand-300 transition-colors shrink-0"
            >
              Hari Ini
            </button>
            <button
              type="button"
              onClick={() => handleQuickPreset('yesterday')}
              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-medium hover:bg-brand-50 hover:text-brand-600 hover:border-brand-300 transition-colors shrink-0"
            >
              Kemarin
            </button>
            <button
              type="button"
              onClick={() => handleQuickPreset('last7')}
              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-medium hover:bg-brand-50 hover:text-brand-600 hover:border-brand-300 transition-colors shrink-0"
            >
              7 Hari
            </button>
            <button
              type="button"
              onClick={() => handleQuickPreset('thisMonth')}
              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-medium hover:bg-brand-50 hover:text-brand-600 hover:border-brand-300 transition-colors shrink-0"
            >
              Bulan Ini
            </button>
          </div>

          {/* Calendar Header & Grid */}
          {renderHeader()}
          {renderDaysOfWeek()}
          {renderCells()}

          {/* Bottom Status / Selection Helper */}
          <div className="p-2.5 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <div>
              {!rangeStart ? (
                <span className="text-slate-400">Pilih tanggal awal</span>
              ) : !rangeEnd ? (
                <span className="text-brand-600 font-semibold animate-pulse">Klik tanggal akhir...</span>
              ) : (
                <span className="font-semibold text-slate-700">
                  {format(rangeStart, 'dd/MM/yyyy')} - {format(rangeEnd, 'dd/MM/yyyy')}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-xs text-slate-400 hover:text-slate-600 px-2 py-0.5 rounded hover:bg-slate-200/50 transition-colors"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
