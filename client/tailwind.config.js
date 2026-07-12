/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        night: {
          950: '#070a14',
          900: '#0a0e1c',
          850: '#0e1326',
          800: '#131a30',
          700: '#1b2440',
          600: '#263153',
        },
        gold: {
          300: '#ecd9a0',
          400: '#dfc178',
          500: '#cfa84e',
          600: '#b58d35',
          700: '#8f6d26',
        },
        player: {
          red: '#e2504c',
          blue: '#3b82d6',
          orange: '#f59e2b',
          white: '#e8e4da',
        },
      },
      fontFamily: {
        display: ['Cinzel', 'serif'],
        body: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 24px rgba(207, 168, 78, 0.25)',
        panel: '0 8px 32px rgba(0, 0, 0, 0.45)',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        shimmer: 'shimmer 2.4s linear infinite',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
    },
  },
  plugins: [],
};
