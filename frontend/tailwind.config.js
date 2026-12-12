/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: '#0B1026',
        card: '#121A3A',
        'card-hover': '#172149',
        border: '#26305A',
        primary: '#E8ECFF',
        muted: '#9AA6D1',
        accent: '#F7B04A',
        cyan: '#22D3EE',
        purple: '#A78BFA',
        proceed: '#34D399',
        reassess: '#FBBF24',
        defer: '#F87171',
        renegotiate: '#818CF8',
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'],
        heading: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
