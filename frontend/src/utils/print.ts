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
