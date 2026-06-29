/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#6366f1',
          hover: '#4f46e5',
        },
        sidebar: {
          DEFAULT: '#1e1b4b',
          text: '#c7d2fe',
          active: '#4f46e5',
        },
        background: '#f8fafc',
      },
      boxShadow: {
        card: '0 1px 3px 0 rgba(0, 0, 0, 0.08), 0 1px 2px -1px rgba(0, 0, 0, 0.06)',
      },
    },
  },
  plugins: [],
};
