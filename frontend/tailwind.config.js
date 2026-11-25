/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#faf4f6',
          100: '#f4e6ec',
          200: '#e8cdd9',
          300: '#d4a7bd',
          400: '#b56f91',
          500: '#7e204a',
          600: '#4A0F2A', // ★ Main Brand Color
          700: '#3d0b22',
          800: '#31081b',
          900: '#250514',
          950: '#14020a',
        },
        sidebar: {
          DEFAULT: '#1a0710',
          foreground: '#f8fafc',
          muted: '#8a7580',
          hover: '#2d0e1d',
          active: '#4A0F2A',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      boxShadow: {
        'soft': '0 2px 15px -3px rgba(0, 0, 0, 0.07), 0 10px 20px -2px rgba(0, 0, 0, 0.04)',
        'glass': '0 8px 32px 0 rgba(31, 38, 135, 0.07)',
      }
    },
  },
  plugins: [],
}
