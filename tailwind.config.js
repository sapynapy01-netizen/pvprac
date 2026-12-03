/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        accent: 'rgb(var(--accent) / <alpha-value>)',
        'accent-ink': 'rgb(var(--accent-ink) / <alpha-value>)',
        pond: '#0a0a0a',
        night: '#141414',     // raised surfaces
        reed: '#1a1a1a',
        line: '#262626',
        mist: '#f4f3f5'
      },
      fontFamily: {
        display: ['"Segoe UI"', 'Arial', 'sans-serif'],
        sans: ['"Segoe UI"', 'Arial', 'sans-serif']
      }
    }
  },
  plugins: []
}
