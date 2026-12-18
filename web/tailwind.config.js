/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        linen: { 50: '#fbf8f2', 100: '#f6f0e4', 200: '#ece2cf', 300: '#dccdb2' },
        indigo: { 700: '#2a3b5f', 800: '#1f2a44', 900: '#161e33' },
        madder: { 400: '#cf6a4a', 500: '#b4472b', 600: '#963821' },
        ochre: { 300: '#e8c274', 400: '#d4a03a', 500: '#b9852a' },
        moss: { 500: '#5d6b45', 600: '#49553a' },
        bark: { 500: '#6b5b50', 700: '#3b2f2a', 900: '#241c18' },
      },
      fontFamily: {
        display: ['Fraunces', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: { card: '0 1px 2px rgba(59,47,42,.08), 0 6px 18px -8px rgba(59,47,42,.25)' },
    },
  },
  plugins: [],
};
