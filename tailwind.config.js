/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        accent: 'rgb(var(--accent) / <alpha-value>)',
        'accent-ink': 'rgb(var(--accent-ink) / <alpha-value>)',
        pond: '#0c0c0e',
        night: '#131316',     // raised surfaces
        reed: '#1a1a1e',
        line: '#27272b',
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
