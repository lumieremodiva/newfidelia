import apiClient from '../services/api';

/** One rejected row returned by the import endpoints. */
export interface ImportRowError {
  row: number;
  column?: string;
  message: string;
}

/** Summary returned by every `/excel/{entity}/import` endpoint. */
export interface ImportResult {
  created: number;
  updated: number;
  skipped: number;
  errors: ImportRowError[];
}

export type ExcelEntity = 'categories' | 'services' | 'products' | 'members';

const ENTITY_LABEL: Record<ExcelEntity, string> = {
  categories: 'Kategori',
  services: 'Layanan',
  products: 'Produk',
  members: 'Membership',
};

/** Extracts the filename from `Content-Disposition`, falling back to a generated name. */
const filenameFromHeaders = (contentDisposition: string | undefined, fallback: string): string => {
  if (!contentDisposition) return fallback;
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(contentDisposition);
  if (utf8?.[1]) return decodeURIComponent(utf8[1]);
  const plain = /filename="?([^";]+)"?/i.exec(contentDisposition);
  return plain?.[1] || fallback;
};

/**
 * Downloads an Excel workbook from the API and triggers the browser save dialog.
 *
 * The file is requested as a blob: the API answers with an .xlsx attachment, and the shared
 * axios interceptor only unwraps JSON envelopes, so the binary passes through untouched.
 */
export const downloadExcel = async (entity: ExcelEntity): Promise<string> => {
  const response = await apiClient.get(`/excel/${entity}/export`, {
    responseType: 'blob',
    timeout: 60000,
  });

  const fallback = `${ENTITY_LABEL[entity]}-Fidelia.xlsx`;
  const filename = filenameFromHeaders(
    response.headers?.['content-disposition'] as string | undefined,
    fallback
  );

  const url = URL.createObjectURL(new Blob([response.data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return filename;
};

/**
 * Uploads a workbook for import.
 *
 * A rejected import answers 400 with `{ error, data: { errors: [...] } }`. The per-row details are
 * needed by the UI, so they are re-attached to the thrown Error as `result`.
 */
export const uploadExcel = async (entity: ExcelEntity, file: File): Promise<ImportResult> => {
  const formData = new FormData();
  formData.append('file', file);

  try {
    const response = await apiClient.post<ImportResult>(`/excel/${entity}/import`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    });
    return (response.data as unknown as ImportResult) || { created: 0, updated: 0, skipped: 0, errors: [] };
  } catch (error: any) {
    const payload = error?.response?.data;
    const result: ImportResult | undefined = payload?.data;
    const message: string = payload?.error || error?.message || 'Import gagal';
    const failure = new Error(message) as Error & { result?: ImportResult };
    if (result) failure.result = result;
    throw failure;
  }
};
