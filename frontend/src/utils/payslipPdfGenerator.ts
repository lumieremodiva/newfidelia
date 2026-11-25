import { PDFDocument, StandardFonts, rgb } from '@cantoo/pdf-lib';
import { PayrollRecord } from '../types';

export interface PayslipPdfOptions {
  slip: PayrollRecord;
  birthDate?: string; // 'YYYY-MM-DD' or 'YYYYMMDD'
  companyName?: string;
  salonBranch?: string;
}

/**
 * Format string date or ISO to YYYYMMDD for password encryption
 */
export const extractYYYYMMDD = (dateStr?: string): string => {
  if (!dateStr) return '20000101';
  // Remove all non-digit characters
  const clean = dateStr.replace(/[^0-9]/g, '');
  if (clean.length === 8) {
    return clean; // Already YYYYMMDD
  }
  if (dateStr.includes('-') || dateStr.includes('/')) {
    const parts = dateStr.split(/[-/]/);
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        // YYYY-MM-DD
        const y = parts[0];
        const m = parts[1].padStart(2, '0');
        const d = parts[2].padStart(2, '0');
        return `${y}${m}${d}`;
      } else if (parts[2].length === 4) {
        // DD-MM-YYYY
        const d = parts[0].padStart(2, '0');
        const m = parts[1].padStart(2, '0');
        const y = parts[2];
        return `${y}${m}${d}`;
      }
    }
  }
  return clean.slice(0, 8).padEnd(8, '0');
};

export const generateEncryptedPayslipPdf = async ({
  slip,
  birthDate,
  companyName = 'FIDELIA SALON & BEAUTY',
  salonBranch = 'Cabang Utama'
}: PayslipPdfOptions): Promise<{ blob: Blob; passwordUsed: string; filename: string }> => {
  const password = extractYYYYMMDD(birthDate);

  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); // A4 Size: 595 x 842 pt
  const { width, height } = page.getSize();

  // Load standard fonts
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  // Colors
  const primaryColor = rgb(0.38, 0.20, 0.85); // Fidelia Brand Violet
  const darkSlate = rgb(0.06, 0.09, 0.16); // Slate 900
  const lightBg = rgb(0.96, 0.97, 0.98); // Slate 50
  const borderGrey = rgb(0.88, 0.91, 0.94); // Slate 200
  const successGreen = rgb(0.02, 0.60, 0.35); // Emerald 600
  const dangerRed = rgb(0.88, 0.15, 0.25); // Rose 600
  const mutedText = rgb(0.40, 0.45, 0.53); // Slate 500

  // 1. Top Decorative Bar
  page.drawRectangle({
    x: 0,
    y: height - 8,
    width: width,
    height: 8,
    color: primaryColor
  });

  // 2. Company Header
  page.drawText(companyName, {
    x: 40,
    y: height - 45,
    size: 16,
    font: fontBold,
    color: primaryColor
  });

  page.drawText(`${salonBranch} • Slip Gaji Resmi Karyawan (RAHASIA & PRIBADI)`, {
    x: 40,
    y: height - 60,
    size: 9,
    font: fontRegular,
    color: mutedText
  });

  // Header Right: Document Title
  const docTitle = 'SLIP GAJI';
  const docTitleWidth = fontBold.widthOfTextAtSize(docTitle, 18);
  page.drawText(docTitle, {
    x: width - 40 - docTitleWidth,
    y: height - 45,
    size: 18,
    font: fontBold,
    color: darkSlate
  });

  const periodLabel = slip.payroll_period_name || 'Periode Penggajian';
  const periodWidth = fontRegular.widthOfTextAtSize(periodLabel, 9);
  page.drawText(periodLabel, {
    x: width - 40 - periodWidth,
    y: height - 60,
    size: 9,
    font: fontRegular,
    color: mutedText
  });

  // Divider line
  page.drawLine({
    start: { x: 40, y: height - 75 },
    end: { x: width - 40, y: height - 75 },
    thickness: 1,
    color: borderGrey
  });

  // 3. Employee Info Card Box
  const infoBoxY = height - 155;
  page.drawRectangle({
    x: 40,
    y: infoBoxY,
    width: width - 80,
    height: 70,
    color: lightBg,
    borderColor: borderGrey,
    borderWidth: 1
  });

  // Info Column 1
  page.drawText('Nama Karyawan:', { x: 55, y: infoBoxY + 50, size: 9, font: fontRegular, color: mutedText });
  page.drawText(slip.employee_name || 'Karyawan Fidelia', { x: 140, y: infoBoxY + 50, size: 9, font: fontBold, color: darkSlate });

  page.drawText('Jabatan / Posisi:', { x: 55, y: infoBoxY + 30, size: 9, font: fontRegular, color: mutedText });
  page.drawText(slip.employee_job_title || 'Staff / Stylist', { x: 140, y: infoBoxY + 30, size: 9, font: fontRegular, color: darkSlate });

  page.drawText('NIK Karyawan:', { x: 55, y: infoBoxY + 12, size: 9, font: fontRegular, color: mutedText });
  page.drawText(slip.employee_nik || '-', { x: 140, y: infoBoxY + 12, size: 9, font: fontRegular, color: darkSlate });

  // Info Column 2
  const col2X = 330;
  page.drawText('Periode Gaji:', { x: col2X, y: infoBoxY + 50, size: 9, font: fontRegular, color: mutedText });
  page.drawText(slip.payroll_period_name || '-', { x: col2X + 85, y: infoBoxY + 50, size: 9, font: fontBold, color: darkSlate });

  page.drawText('Status Dokumen:', { x: col2X, y: infoBoxY + 30, size: 9, font: fontRegular, color: mutedText });
  page.drawText(slip.status === 'APPROVED' ? 'DISETUJUI / RESMI' : slip.status, {
    x: col2X + 85,
    y: infoBoxY + 30,
    size: 9,
    font: fontBold,
    color: successGreen
  });

  page.drawText('Tanggal Terbit:', { x: col2X, y: infoBoxY + 12, size: 9, font: fontRegular, color: mutedText });
  const printDate = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
  page.drawText(printDate, { x: col2X + 85, y: infoBoxY + 12, size: 9, font: fontRegular, color: darkSlate });

  // 4. Section 1: PENERIMAAN / EARNINGS
  let currentY = infoBoxY - 30;
  page.drawText('A. PENDAPATAN & PENERIMAAN (EARNINGS)', {
    x: 40,
    y: currentY,
    size: 11,
    font: fontBold,
    color: primaryColor
  });

  currentY -= 15;
  // Table Header Earnings
  page.drawRectangle({
    x: 40,
    y: currentY - 6,
    width: width - 80,
    height: 20,
    color: rgb(0.92, 0.94, 0.98)
  });
  page.drawText('Komponen Pendapatan', { x: 50, y: currentY, size: 9, font: fontBold, color: darkSlate });
  page.drawText('Jumlah (IDR)', { x: width - 120, y: currentY, size: 9, font: fontBold, color: darkSlate });

  // Item: Gaji Pokok
  currentY -= 22;
  page.drawText('1. Gaji Pokok (Base Salary)', { x: 50, y: currentY, size: 9, font: fontRegular, color: darkSlate });
  const baseSalaryStr = `Rp ${slip.base_salary.toLocaleString('id-ID')}`;
  const baseSalaryWidth = fontBold.widthOfTextAtSize(baseSalaryStr, 9);
  page.drawText(baseSalaryStr, { x: width - 50 - baseSalaryWidth, y: currentY, size: 9, font: fontBold, color: darkSlate });

  // Item: Komisi Layanan
  currentY -= 18;
  page.drawText('2. Total Komisi Layanan Stylist', { x: 50, y: currentY, size: 9, font: fontRegular, color: darkSlate });
  const commStr = `Rp ${slip.total_commission.toLocaleString('id-ID')}`;
  const commWidth = fontBold.widthOfTextAtSize(commStr, 9);
  page.drawText(commStr, { x: width - 50 - commWidth, y: currentY, size: 9, font: fontBold, color: successGreen });

  // Additional dynamic earnings items
  const earningItems = slip.items?.filter((it) => it.type === 'EARNING') || [];
  earningItems.forEach((it, idx) => {
    currentY -= 18;
    const label = `${idx + 3}. ${it.name}${it.notes ? ` (${it.notes})` : ''}`;
    page.drawText(label, { x: 50, y: currentY, size: 9, font: fontRegular, color: darkSlate });
    const itAmtStr = `Rp ${it.amount.toLocaleString('id-ID')}`;
    const itAmtWidth = fontBold.widthOfTextAtSize(itAmtStr, 9);
    page.drawText(itAmtStr, { x: width - 50 - itAmtWidth, y: currentY, size: 9, font: fontBold, color: successGreen });
  });

  // Total Earnings subtotal line
  currentY -= 12;
  page.drawLine({
    start: { x: 40, y: currentY },
    end: { x: width - 40, y: currentY },
    thickness: 0.5,
    color: borderGrey
  });
  currentY -= 16;
  const totalEarningVal = slip.base_salary + slip.total_commission + slip.total_earnings;
  page.drawText('TOTAL PENDAPATAN KOTOR (A):', { x: 50, y: currentY, size: 9, font: fontBold, color: darkSlate });
  const totalEarningStr = `Rp ${totalEarningVal.toLocaleString('id-ID')}`;
  const totalEarningWidth = fontBold.widthOfTextAtSize(totalEarningStr, 9);
  page.drawText(totalEarningStr, { x: width - 50 - totalEarningWidth, y: currentY, size: 9, font: fontBold, color: successGreen });

  // 5. Section 2: POTONGAN / DEDUCTIONS
  currentY -= 35;
  page.drawText('B. POTONGAN (DEDUCTIONS)', {
    x: 40,
    y: currentY,
    size: 11,
    font: fontBold,
    color: dangerRed
  });

  currentY -= 15;
  // Table Header Deductions
  page.drawRectangle({
    x: 40,
    y: currentY - 6,
    width: width - 80,
    height: 20,
    color: rgb(0.99, 0.93, 0.94)
  });
  page.drawText('Komponen Potongan', { x: 50, y: currentY, size: 9, font: fontBold, color: darkSlate });
  page.drawText('Jumlah (IDR)', { x: width - 120, y: currentY, size: 9, font: fontBold, color: darkSlate });

  const deductionItems = slip.items?.filter((it) => it.type === 'DEDUCTION') || [];
  if (deductionItems.length === 0) {
    currentY -= 20;
    page.drawText('Tidak ada potongan pada periode ini', { x: 50, y: currentY, size: 9, font: fontRegular, color: mutedText });
    const zeroStr = 'Rp 0';
    const zeroWidth = fontRegular.widthOfTextAtSize(zeroStr, 9);
    page.drawText(zeroStr, { x: width - 50 - zeroWidth, y: currentY, size: 9, font: fontRegular, color: mutedText });
  } else {
    deductionItems.forEach((it, idx) => {
      currentY -= 20;
      const label = `${idx + 1}. ${it.name}${it.notes ? ` (${it.notes})` : ''}`;
      page.drawText(label, { x: 50, y: currentY, size: 9, font: fontRegular, color: darkSlate });
      const itAmtStr = `-Rp ${it.amount.toLocaleString('id-ID')}`;
      const itAmtWidth = fontBold.widthOfTextAtSize(itAmtStr, 9);
      page.drawText(itAmtStr, { x: width - 50 - itAmtWidth, y: currentY, size: 9, font: fontBold, color: dangerRed });
    });
  }

  // Total Deductions line
  currentY -= 12;
  page.drawLine({
    start: { x: 40, y: currentY },
    end: { x: width - 40, y: currentY },
    thickness: 0.5,
    color: borderGrey
  });
  currentY -= 16;
  page.drawText('TOTAL POTONGAN (B):', { x: 50, y: currentY, size: 9, font: fontBold, color: darkSlate });
  const totalDedStr = `-Rp ${slip.total_deductions.toLocaleString('id-ID')}`;
  const totalDedWidth = fontBold.widthOfTextAtSize(totalDedStr, 9);
  page.drawText(totalDedStr, { x: width - 50 - totalDedWidth, y: currentY, size: 9, font: fontBold, color: dangerRed });

  // 6. Section 3: GAJI BERSIH (TAKE HOME PAY)
  currentY -= 40;
  const netBoxHeight = 55;
  page.drawRectangle({
    x: 40,
    y: currentY - netBoxHeight + 15,
    width: width - 80,
    height: netBoxHeight,
    color: darkSlate
  });

  page.drawText('GAJI BERSIH DITERIMA (TAKE-HOME PAY):', {
    x: 60,
    y: currentY - 5,
    size: 11,
    font: fontBold,
    color: rgb(0.85, 0.90, 1.0)
  });

  page.drawText('Formula: Total Pendapatan Kotor (A) - Total Potongan (B)', {
    x: 60,
    y: currentY - 22,
    size: 8,
    font: fontRegular,
    color: rgb(0.65, 0.70, 0.80)
  });

  const netSalaryStr = `Rp ${slip.net_salary.toLocaleString('id-ID')}`;
  const netSalaryWidth = fontBold.widthOfTextAtSize(netSalaryStr, 18);
  page.drawText(netSalaryStr, {
    x: width - 60 - netSalaryWidth,
    y: currentY - 15,
    size: 18,
    font: fontBold,
    color: rgb(0.25, 0.88, 0.55)
  });

  // 7. Security Notice & Footer Signatures
  currentY -= 75;
  page.drawText('Keterangan Keamanan Dokumen:', { x: 40, y: currentY, size: 8, font: fontBold, color: mutedText });
  page.drawText(
    'Dokumen ini bersifat rahasia dan diterbitkan secara digital oleh Sistem Fidelia POS.',
    { x: 40, y: currentY - 12, size: 8, font: fontRegular, color: mutedText }
  );
  page.drawText(
    `File PDF dilindungi enkripsi kata sandi (${password ? 'Format Tanggal Lahir YYYYMMDD' : 'Terkunci'}).`,
    { x: 40, y: currentY - 24, size: 8, font: fontRegular, color: mutedText }
  );

  // Signatures
  const signCol1X = 70;
  const signCol2X = width - 180;
  const signY = currentY - 60;

  page.drawText('Diterima Oleh,', { x: signCol1X, y: signY, size: 9, font: fontRegular, color: darkSlate });
  page.drawText('Disetujui Oleh,', { x: signCol2X, y: signY, size: 9, font: fontRegular, color: darkSlate });

  page.drawLine({
    start: { x: signCol1X - 10, y: signY - 45 },
    end: { x: signCol1X + 110, y: signY - 45 },
    thickness: 1,
    color: borderGrey
  });
  page.drawText(slip.employee_name || 'Karyawan', { x: signCol1X, y: signY - 58, size: 9, font: fontBold, color: darkSlate });

  page.drawLine({
    start: { x: signCol2X - 10, y: signY - 45 },
    end: { x: signCol2X + 110, y: signY - 45 },
    thickness: 1,
    color: borderGrey
  });
  page.drawText('Finance / Management', { x: signCol2X, y: signY - 58, size: 9, font: fontBold, color: darkSlate });

  // 8. Encrypt the Document using user's password (YYYYMMDD)
  await doc.encrypt({
    userPassword: password,
    ownerPassword: `Fidelia_SuperAdmin_${password}_Protected`,
    permissions: {
      printing: 'highResolution',
      modifying: false,
      copying: true,
      annotating: false,
      fillingForms: false,
      contentAccessibility: true,
      documentAssembly: false
    }
  });

  const pdfBytes = await doc.save();
  const blob = new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' });
  const sanitizedPeriod = (slip.payroll_period_name || 'Period').replace(/[^a-zA-Z0-9_-]/g, '_');
  const sanitizedName = (slip.employee_name || 'Staff').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `Slip_Gaji_${sanitizedPeriod}_${sanitizedName}.pdf`;

  return { blob, passwordUsed: password, filename };
};
