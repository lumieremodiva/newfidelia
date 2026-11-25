import apiClient from './api';

export interface VerseResponse {
  id?: string;
  verse: string;
  reference?: string;
  date_key?: string;
  created_at?: string;
}

export const verseService = {
  /**
   * Verse of the day. Errors are propagated instead of showing a hardcoded verse - the dashboard
   * simply hides the widget when there is nothing (real) to show.
   */
  getTodayVerse: async (): Promise<string> => {
    const response = await apiClient.get<VerseResponse>('/verses/today');
    return response.data?.verse ?? '';
  },
};
