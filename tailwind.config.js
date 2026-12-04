/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class', // Kelp & Clay is a dark-only theme: <html class="dark">
  theme: {
    extend: {
      colors: {
        white: '#F4EEDF',
        brand: { 50: '#FBEDE6', 100: '#F6D7C8', 200: '#F0B9A0', 400: '#F0956B', 500: '#E67E50', 600: '#BF5128', 700: '#A8431F', 800: '#7F3216', 900: '#5C2410' },
        kcal: { DEFAULT: '#E67E50', soft: '#3A2A1F', ink: '#F0956B' },
        water: { DEFAULT: '#7FD6BD', soft: '#1F3A33', ink: '#7FD6BD' },
        sage: '#B3C77E', mustard: '#EBC95C', rose: '#D9A0C0',
        ink: { DEFAULT: '#F1EBDD', 2: '#B5BFA6', 3: '#97A388' },
        canvas: '#151A12',
        night: { DEFAULT: '#151A12', card: '#212A1D', line: '#3A4733' },
      },
      fontFamily: {
        sans: ['"Bricolage Grotesque Variable"', 'Bricolage Grotesque', 'Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      boxShadow: { card: '0 1px 2px rgba(15,26,20,.05), 0 4px 16px rgba(15,26,20,.05)' },
      keyframes: { wave: { '0%': { transform: 'translateX(0)' }, '100%': { transform: 'translateX(-50%)' } }, shimmer: { '100%': { transform: 'translateX(100%)' } } },
      animation: { wave: 'wave 7s linear infinite', 'wave-slow': 'wave 11s linear infinite', shimmer: 'shimmer 1.4s infinite' },
    },
  },
  plugins: [],
};
