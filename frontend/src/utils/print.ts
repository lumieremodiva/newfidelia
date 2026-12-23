/**
 * Printing helper.
 *
 * The print stylesheet in index.css hides everything except the element(s) marked with
 * `.print-area` (and the thermal receipt). Without toggling `body.print-mode` first, a plain
 * `window.print()` produced a blank page: the old rule hid the entire body unconditionally.
 */
export const PRINT_MODE_CLASS = 'print-mode';
export const PRINT_AREA_CLASS = 'print-area';
export const THERMAL_PRINT_CLASS = 'print-thermal';
export const THERMAL_RECEIPT_PRINT_COPY_ID = 'thermal-receipt-print-copy';

/**
 * Print a thermal receipt from a body-level clone. The live receipt is inside a centered,
 * positioned Modal; printing it in-place makes browser/driver coordinates inherit that modal.
 */
export const printThermalReceipt = (): void => {
  const receipt = document.getElementById('thermal-receipt');
  if (!receipt) return;

  document.getElementById(THERMAL_RECEIPT_PRINT_COPY_ID)?.remove();
  const printCopy = receipt.cloneNode(true) as HTMLElement;
  printCopy.id = THERMAL_RECEIPT_PRINT_COPY_ID;
  document.body.appendChild(printCopy);
  document.body.classList.add(PRINT_MODE_CLASS, THERMAL_PRINT_CLASS);

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    printCopy.remove();
    document.body.classList.remove(PRINT_MODE_CLASS, THERMAL_PRINT_CLASS);
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup);
  window.setTimeout(() => {
    try {
      window.print();
    } finally {
      // afterprint is missing in some browsers; clean up after the dialog closes.
      window.setTimeout(cleanup, 1000);
    }
  }, 50);
};

/**
 * Prints only the regions marked with `.print-area`.
 * Falls back to a normal print dialog when the browser does not fire `afterprint`.
 */
export const printArea = (modeClass?: string): void => {
  document.body.classList.add(PRINT_MODE_CLASS);
  if (modeClass) document.body.classList.add(modeClass);

  const cleanup = () => {
    document.body.classList.remove(PRINT_MODE_CLASS);
    if (modeClass) document.body.classList.remove(modeClass);
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup);

  // Let the browser apply the print stylesheet before opening the dialog.
  window.setTimeout(() => {
    try {
      window.print();
    } finally {
      // Some browsers (older Safari) never fire afterprint; do not leave the page in print mode.
      window.setTimeout(cleanup, 1000);
    }
  }, 50);
};
