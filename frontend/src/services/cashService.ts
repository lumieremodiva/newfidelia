import type { DateRange } from '../components/ui/DateRangePicker';
import apiClient from './api';

export type CashEntryInput = {
  kind: 'deposit' | 'expense';
  description: string;
  amount: number;
};

type CashEntry = CashEntryInput & { id: string; created_at: string };

export type CashSnapshot = { balance: number; entries: CashEntry[] };

export const cashService = {
  async get(range: DateRange): Promise<CashSnapshot> {
    return (await apiClient.get<CashSnapshot>('/cash', {
      params: { start_date: range.startDate, end_date: range.endDate },
    })).data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/cash/entries/${id}`);
  },
  async save(id: string, input: CashEntryInput): Promise<void> {
    await apiClient.put(`/cash/entries/${id}`, input);
  },
};
