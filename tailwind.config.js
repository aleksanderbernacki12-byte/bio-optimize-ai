/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./App.{js,jsx,ts,tsx}", "./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        bio: {
          dark:           "#0a0a0f",
          raised:         "#11121a",
          card:           "#16171f",
          "card-hi":      "#1d1f2a",
          border:         "#1e2028",
          "border-strong":"#252630",
          text:           "#f4f5f8",
          muted:          "#8a8b91",
          faint:          "#4a4b55",
          accent:         "#00E5C7",
          "accent-on":    "#00211d",
          danger:         "#ff5d6c",
        },
      },
      fontFamily: {
        sans: ["System"],
      },
    },
  },
  plugins: [],
};
