/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class', '[data-theme="dark"]'],
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: 'var(--bg)',
        surface: 'var(--surface-1)',
        surfaceSecondary: 'var(--surface-2)',
        surfaceElevated: 'var(--surface-3)',
        borderSubtle: 'var(--border)',
        brand: {
          blue: '#4F7CFF',
          cyan: '#22C6D8',
          violet: '#9270F8',
        },
        semantic: {
          success: '#17A879',
          warning: '#D88A17',
          danger: '#D95870',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
