/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        table: {
          felt: '#0e3b2e',
          deep: '#071f19',
          gold: '#d9a441',
        },
      },
    },
  },
  plugins: [],
};
