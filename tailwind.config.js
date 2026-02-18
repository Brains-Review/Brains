/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        brainsGold: '#C69C3F',
        brainsDarkGreen: '#14522E',
        brainsLightGreen: '#76A54C',
        primaryText: '#1D1D1F',
      }
    },
  },
  plugins: [],
}