/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        stadium: {
          bg: '#090F1C',
          surface: '#131F30',
          elevated: '#18273B',
          border: '#26374A',
        },
        accent: {
          lime: '#C7F36B',
          teal: '#39C6B5',
          wicket: '#FF5364',
        },
        ink: {
          primary: '#FFFFFF',
          secondary: '#A8B4C5',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Space Grotesk', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 8px 24px rgba(0, 0, 0, 0.28)',
      },
    },
  },
  plugins: [],
};
