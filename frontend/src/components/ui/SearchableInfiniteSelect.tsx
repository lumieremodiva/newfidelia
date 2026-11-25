import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Search, ChevronDown, Check, X, Layers, Loader2, CheckSquare, Square } from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface InfiniteSelectItem {
  id: string | number;
  label: string;
  subLabel?: string;
  badge?: string;
  avatarText?: string;
  disabled?: boolean;
  rawData?: any;
}

export interface SelectOptionItem {
  value: string | number;
  label: string;
  subLabel?: string;
  badge?: string;
  avatarText?: string;
  disabled?: boolean;
}

export interface SearchableInfiniteSelectProps {
  label?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  items?: InfiniteSelectItem[];
  options?: SelectOptionItem[];
  value?: string | number | (string | number)[];
  values?: (string | number)[];
  onChange?: (value: any) => void;
  onChangeValues?: (values: string[]) => void;
  multiple?: boolean;
  pageSize?: number;
  disabled?: boolean;
  clearable?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  triggerClassName?: string;
  helperText?: string;
  error?: string;
  required?: boolean;
  name?: string;
  id?: string;
}

export const SearchableInfiniteSelect: React.FC<SearchableInfiniteSelectProps> = ({
  label,
  placeholder = '-- Pilih Opsi --',
  searchPlaceholder = 'Cari opsi...',
  items,
  options,
  value,
  values,
  onChange,
  onChangeValues,
  multiple = false,
  pageSize = 10,
  disabled = false,
  clearable = true,
  size = 'md',
  className,
  triggerClassName,
  helperText,
  error,
  required = false,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [displayedCount, setDisplayedCount] = useState<number>(pageSize);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Normalize items from either `items` or `options`
  const normalizedItems: InfiniteSelectItem[] = useMemo(() => {
    if (items && Array.isArray(items)) {
      return items.map((i) => ({ ...i, id: String(i.id) }));
    }
    if (options && Array.isArray(options)) {
      return options.map((opt) => ({
        id: String(opt.value),
        label: opt.label,
        subLabel: opt.subLabel,
        badge: opt.badge,
        avatarText: opt.avatarText,
        disabled: opt.disabled,
      }));
    }
    return [];
  }, [items, options]);

  // Normalize selected IDs array for multi-select and single ID for single-select
  const currentSelectedValues: string[] = useMemo(() => {
    if (multiple) {
      if (Array.isArray(values)) return values.map(String);
      if (Array.isArray(value)) return value.map(String);
      if (value !== undefined && value !== null && value !== '') return [String(value)];
      return [];
    }
    if (value !== undefined && value !== null && value !== '') return [String(value)];
    return [];
  }, [multiple, values, value]);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Focus search input when dropdown opens
  useEffect(() => {
    if (isOpen) {
      setSearchQuery('');
      setDisplayedCount(pageSize);
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    }
  }, [isOpen, pageSize]);

  // Filter items dynamically based on search query
  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return normalizedItems;
    const query = searchQuery.toLowerCase().trim();
    return normalizedItems.filter((item) => {
      const matchLabel = item.label.toLowerCase().includes(query);
      const matchSub = item.subLabel ? item.subLabel.toLowerCase().includes(query) : false;
      const matchBadge = item.badge ? item.badge.toLowerCase().includes(query) : false;
      return matchLabel || matchSub || matchBadge;
    });
  }, [normalizedItems, searchQuery]);

  // Reset pagination count when search query changes
  useEffect(() => {
    setDisplayedCount(pageSize);
  }, [searchQuery, pageSize]);

  // Paginated items to render
  const paginatedItems = useMemo(() => {
    return filteredItems.slice(0, displayedCount);
  }, [filteredItems, displayedCount]);

  const hasMore = displayedCount < filteredItems.length;

  // Infinite scroll trigger
  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    const isNearBottom = target.scrollTop + target.clientHeight >= target.scrollHeight - 25;

    if (isNearBottom && hasMore && !isLoadingMore) {
      setIsLoadingMore(true);
      setTimeout(() => {
        setDisplayedCount((prev) => Math.min(prev + pageSize, filteredItems.length));
        setIsLoadingMore(false);
      }, 100);
    }
  };

  const selectedItems = useMemo(() => {
    const set = new Set(currentSelectedValues);
    return normalizedItems.filter((item) => set.has(String(item.id)));
  }, [normalizedItems, currentSelectedValues]);

  const handleSelect = (item: InfiniteSelectItem) => {
    if (item.disabled) return;
    const itemIdStr = String(item.id);

    if (multiple) {
      const exists = currentSelectedValues.includes(itemIdStr);
      const newValues = exists
        ? currentSelectedValues.filter((id) => id !== itemIdStr)
        : [...currentSelectedValues, itemIdStr];

      if (onChangeValues) onChangeValues(newValues);
      if (onChange) onChange(newValues);
    } else {
      if (onChange) onChange(item.id);
      setIsOpen(false);
    }
  };

  const handleSelectAllFiltered = () => {
    const availableFilteredIds = filteredItems.filter((i) => !i.disabled).map((i) => String(i.id));
    const set = new Set([...currentSelectedValues, ...availableFilteredIds]);
    const newValues = Array.from(set);
    if (onChangeValues) onChangeValues(newValues);
    if (onChange) onChange(newValues);
  };

  const handleClearAll = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (multiple) {
      if (onChangeValues) onChangeValues([]);
      if (onChange) onChange([]);
    } else {
      if (onChange) onChange('');
    }
  };

  // Render trigger display label
  const renderTriggerLabel = () => {
    if (multiple) {
      if (selectedItems.length === 0) {
        return <span className="text-slate-400 font-normal truncate">{placeholder}</span>;
      }
      if (selectedItems.length === 1) {
        return (
          <span className="font-semibold text-slate-900 truncate block">
            {selectedItems[0].label}
          </span>
        );
      }
      if (selectedItems.length === 2) {
        return (
          <span className="font-semibold text-slate-900 truncate block">
            {selectedItems[0].label}, {selectedItems[1].label}
          </span>
        );
      }
      return (
        <span className="font-semibold text-slate-900 truncate block">
          {selectedItems[0].label}, +{selectedItems.length - 1} lainnya ({selectedItems.length} dipilih)
        </span>
      );
    }

    // Single select
    const singleSelected = selectedItems[0];
    if (singleSelected) {
      return (
        <span className="font-semibold text-slate-900 truncate block">
          {singleSelected.label}
        </span>
      );
    }
    return <span className="text-slate-400 font-normal truncate">{placeholder}</span>;
  };

  const hasSelection = currentSelectedValues.length > 0 && currentSelectedValues[0] !== '';

  const sizeClasses = {
    sm: 'h-8 px-2.5 py-1 text-xs rounded-lg',
    md: 'h-9 px-3 py-2 text-xs rounded-xl',
    lg: 'h-10 px-3.5 py-2.5 text-sm rounded-xl',
  }[size];

  return (
    <div className={twMerge('relative w-full space-y-1', className)} ref={containerRef}>
      {label && (
        <label className="block text-xs font-semibold text-slate-700">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}

      {/* Trigger Button */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(!isOpen)}
        className={twMerge(
          clsx(
            'w-full flex items-center justify-between gap-2 border bg-white text-left transition-all shadow-xs outline-none cursor-pointer',
            sizeClasses,
            isOpen ? 'border-brand-500 ring-2 ring-brand-100' : 'border-slate-300 hover:border-slate-400',
            error && 'border-rose-400 focus:border-rose-500 ring-rose-100',
            disabled && 'bg-slate-100 text-slate-400 cursor-not-allowed border-slate-200'
          ),
          triggerClassName
        )}
      >
        <div className="flex items-center gap-2 truncate min-w-0 flex-1">
          {renderTriggerLabel()}
        </div>

        <div className="flex items-center gap-1 shrink-0 text-slate-400">
          {clearable && hasSelection && !disabled && (
            <span
              onClick={handleClearAll}
              className="p-0.5 hover:text-slate-600 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
              title="Hapus Pilihan"
            >
              <X className="w-3.5 h-3.5" />
            </span>
          )}
          <ChevronDown
            className={clsx(
              'w-4 h-4 transition-transform duration-200',
              isOpen && 'rotate-180 text-brand-600'
            )}
          />
        </div>
      </button>

      {/* Dropdown Popover */}
      {isOpen && (
        <div className="absolute z-50 left-0 right-0 mt-1.5 bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden animate-in fade-in-50 zoom-in-95 duration-100 min-w-[200px]">
          {/* Search Header */}
          <div className="p-2 border-b border-slate-100 bg-slate-50/90 space-y-1">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-md hover:bg-slate-100"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between px-1 text-[10px] text-slate-500 font-medium">
              <span>
                {filteredItems.length} opsi {multiple && hasSelection && `• (${currentSelectedValues.length} dipilih)`}
              </span>
              {multiple && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSelectAllFiltered}
                    className="text-brand-600 hover:text-brand-700 font-bold hover:underline cursor-pointer"
                  >
                    Pilih Semua
                  </button>
                  {hasSelection && (
                    <>
                      <span>•</span>
                      <button
                        type="button"
                        onClick={() => handleClearAll()}
                        className="text-rose-600 hover:text-rose-700 font-bold hover:underline cursor-pointer"
                      >
                        Kosongkan
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Items List with Infinite Scroll Pagination */}
          <div
            ref={listRef}
            onScroll={handleScroll}
            className="max-h-56 overflow-y-auto divide-y divide-slate-50 p-1 scroll-smooth"
          >
            {paginatedItems.length === 0 ? (
              <div className="py-6 text-center px-4">
                <Layers className="w-6 h-6 mx-auto text-slate-300 mb-1 stroke-1" />
                <p className="text-xs font-semibold text-slate-600">Tidak ada opsi ditemukan</p>
                {searchQuery && (
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    Tidak cocok dengan kata kunci &quot;{searchQuery}&quot;
                  </p>
                )}
              </div>
            ) : (
              paginatedItems.map((item) => {
                const isSelected = currentSelectedValues.includes(String(item.id));
                return (
                  <div
                    key={String(item.id)}
                    onClick={() => handleSelect(item)}
                    className={clsx(
                      'flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition-all',
                      isSelected
                        ? 'bg-brand-50 text-brand-900 font-semibold'
                        : 'hover:bg-slate-50 text-slate-800',
                      item.disabled && 'opacity-50 cursor-not-allowed bg-transparent'
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {multiple ? (
                        <div className="shrink-0 text-slate-400">
                          {isSelected ? (
                            <CheckSquare className="w-3.5 h-3.5 text-brand-600 fill-brand-50" />
                          ) : (
                            <Square className="w-3.5 h-3.5 text-slate-300 hover:text-slate-400" />
                          )}
                        </div>
                      ) : (
                        item.avatarText && (
                          <div
                            className={clsx(
                              'w-6 h-6 rounded-full flex items-center justify-center font-bold text-[9px] shrink-0',
                              isSelected
                                ? 'bg-brand-600 text-white shadow-xs'
                                : 'bg-indigo-50 text-indigo-600 border border-indigo-100'
                            )}
                          >
                            {item.avatarText}
                          </div>
                        )
                      )}

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="font-semibold text-slate-900 truncate">{item.label}</p>
                          {item.badge && (
                            <span
                              className={clsx(
                                'text-[9px] font-medium px-1.5 py-0.2 rounded-md shrink-0',
                                item.disabled
                                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                  : 'bg-slate-100 text-slate-600'
                              )}
                            >
                              {item.badge}
                            </span>
                          )}
                        </div>
                        {item.subLabel && (
                          <p className="text-[10px] text-slate-400 truncate mt-0.5">
                            {item.subLabel}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-1">
                      {!multiple && isSelected && <Check className="w-3.5 h-3.5 text-brand-600" />}
                    </div>
                  </div>
                );
              })
            )}

            {/* Loading more indicator / end of list pagination */}
            {hasMore && (
              <div className="py-2 text-center text-[10px] text-slate-400 flex items-center justify-center gap-1.5">
                <Loader2 className="w-3 h-3 animate-spin text-brand-500" />
                <span>Memuat lebih banyak (halaman {Math.ceil(displayedCount / pageSize)})...</span>
              </div>
            )}
            {!hasMore && filteredItems.length > pageSize && (
              <div className="py-1.5 text-center text-[9px] text-slate-400">
                Semua {filteredItems.length} opsi telah dimuat
              </div>
            )}
          </div>
        </div>
      )}

      {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}
      {helperText && !error && <p className="text-xs text-slate-500">{helperText}</p>}
    </div>
  );
};

export default SearchableInfiniteSelect;
