/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      borderWidth: { 2: '1px' },
      colors: {
        accent: 'rgb(var(--accent) / <alpha-value>)',
        'accent-ink': 'rgb(var(--accent-ink) / <alpha-value>)',
        pond: '#0d0f0c',
        night: '#151813',     // raised surfaces
        reed: '#262b22',
        line: '#2d3328',
        mist: '#E8E8E8'
      },
      fontFamily: {
        display: ['"Chakra Petch"', 'system-ui', 'sans-serif'],
        sans: ['"IBM Plex Sans"', 'system-ui', 'sans-serif']
      }
    }
  },
  plugins: []
}
