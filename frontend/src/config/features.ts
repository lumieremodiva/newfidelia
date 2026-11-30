/**
 * Feature flag tampilan (bukan penghapusan kode).
 *
 * Fitur yang dimatikan di sini tetap utuh di backend & frontend — hanya disembunyikan dari
 * antarmuka. Ubah ke `true` untuk memunculkannya kembali tanpa mengubah kode lain.
 */
export const SHOW_APPOINTMENTS = false;

/** Menu & widget "Booking & Jadwal" (janji temu) tampil atau tidak. */
export const isAppointmentsVisible = (): boolean => SHOW_APPOINTMENTS;
