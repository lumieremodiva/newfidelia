import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRINT_MODE_CLASS, THERMAL_PRINT_CLASS, printArea } from './print';

/** jsdom does not implement window.print, so each test installs its own stub. */
const installPrintStub = (): ReturnType<typeof vi.fn> => {
  const stub = vi.fn();
  Object.defineProperty(window, 'print', {
    configurable: true,
    writable: true,
    value: stub,
  });
  return stub;
};

describe('printArea', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.className = '';
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    document.body.className = '';
  });

  it('adds the print-mode class to the body before opening the dialog', () => {
    const printStub = installPrintStub();

    printArea();

    expect(document.body.classList.contains(PRINT_MODE_CLASS)).toBe(true);
    // The class has to land before window.print(), otherwise the page prints blank.
    expect(printStub).not.toHaveBeenCalled();
  });

  it('adds and removes a print-specific mode class', () => {
    const printStub = installPrintStub();

    printArea(THERMAL_PRINT_CLASS);
    expect(document.body.classList.contains(THERMAL_PRINT_CLASS)).toBe(true);

    vi.advanceTimersByTime(50);
    window.dispatchEvent(new Event('afterprint'));
    expect(document.body.classList.contains(THERMAL_PRINT_CLASS)).toBe(false);
    expect(printStub).toHaveBeenCalledTimes(1);
  });

  it('calls window.print once after the style flush delay', () => {
    const printStub = installPrintStub();

    printArea();
    vi.advanceTimersByTime(49);
    expect(printStub).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(printStub).toHaveBeenCalledTimes(1);
    expect(document.body.classList.contains(PRINT_MODE_CLASS)).toBe(true);
  });

  it('removes the print-mode class when the browser fires afterprint', () => {
    const printStub = installPrintStub();

    printArea();
    vi.advanceTimersByTime(50);
    expect(printStub).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new Event('afterprint'));

    expect(document.body.classList.contains(PRINT_MODE_CLASS)).toBe(false);
  });

  it('falls back to a timeout when afterprint never fires', () => {
    const printStub = installPrintStub();

    printArea();
    vi.advanceTimersByTime(50);
    expect(document.body.classList.contains(PRINT_MODE_CLASS)).toBe(true);

    // The safety cleanup is scheduled 1000ms after window.print().
    vi.advanceTimersByTime(999);
    expect(document.body.classList.contains(PRINT_MODE_CLASS)).toBe(true);

    vi.advanceTimersByTime(1);
    expect(document.body.classList.contains(PRINT_MODE_CLASS)).toBe(false);
  });

  it('does not leak the afterprint listener between prints', () => {
    const printStub = installPrintStub();
    const removeSpy = vi.spyOn(window, 'removeEventListener');

    printArea();
    vi.advanceTimersByTime(50);
    window.dispatchEvent(new Event('afterprint'));

    expect(printStub).toHaveBeenCalledTimes(1);
    expect(removeSpy).toHaveBeenCalledWith('afterprint', expect.any(Function));
  });
});
