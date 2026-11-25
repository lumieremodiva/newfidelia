// Shared test setup: registers the jest-dom matchers (toBeInTheDocument, toHaveClass, ...) on
// Vitest's expect. The `/vitest` entry point also augments the Vitest types so tsc keeps working.
import '@testing-library/jest-dom/vitest';
