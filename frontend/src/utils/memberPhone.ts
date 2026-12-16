export function validateMemberPhone(phone: string): string {
  const clean = phone.replace(/[\s()-]/g, '');
  if (!clean) return 'Nomor HP member wajib diisi.';
  if (!/^(?:08|\+?628)[0-9]{8,12}$/.test(clean)) {
    return 'Masukkan nomor HP yang diawali 08, 628, atau +628.';
  }
  return '';
}
