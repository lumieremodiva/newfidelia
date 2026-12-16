import React, { useState } from 'react';
import { twMerge } from 'tailwind-merge';
import { Trash2 } from 'lucide-react';
import Button from './Button';

export function useBulkSelection(items: { id: string }[]) {
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const ids = items.filter(({ id }) => selected.has(id)).map(({ id }) => id);
  const allSelected = items.length > 0 && ids.length === items.length;

  const reset = () => {
    setSelecting(false);
    setSelected(new Set());
  };

  return {
    selecting,
    ids,
    allSelected,
    start: () => setSelecting(true),
    reset,
    toggleAll: () => setSelected(new Set(allSelected ? [] : items.map(({ id }) => id))),
    toggle: (id: string) => setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    }),
  };
}

interface BulkSelectActionsProps {
  selection: ReturnType<typeof useBulkSelection>;
  total: number;
  onDelete: () => void;
  disabled: boolean;
  controlClassName?: string;
}

export default function BulkSelectActions({ selection, total, onDelete, disabled, controlClassName }: BulkSelectActionsProps) {
  if (!selection.selecting) {
    return (
      <Button
        variant="outline"
        size="sm"
        className={controlClassName}
        onClick={selection.start}
        disabled={disabled || total === 0}
      >
        Select
      </Button>
    );
  }

  return (
    <>
      <label className={twMerge('flex items-center gap-1.5 px-2 text-xs font-semibold text-slate-700', controlClassName)}>
        <input
          type="checkbox"
          checked={selection.allSelected}
          onChange={selection.toggleAll}
          disabled={disabled || total === 0}
          className="h-4 w-4 accent-brand-600"
        />
        Select All ({total})
      </label>
      <Button
        variant="danger"
        size="sm"
        className={controlClassName}
        leftIcon={<Trash2 className="h-3.5 w-3.5" />}
        onClick={onDelete}
        disabled={disabled || selection.ids.length === 0}
      >
        Hapus Terpilih ({selection.ids.length})
      </Button>
      <Button variant="outline" size="sm" className={controlClassName} onClick={selection.reset} disabled={disabled}>
        Batal
      </Button>
    </>
  );
}
