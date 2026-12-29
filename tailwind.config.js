/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./App.tsx", "./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        pitch: { DEFAULT: "#05070A", soft: "#0B0F0C", card: "#101512" },
        neon: { DEFAULT: "#39FF88", dim: "#1F8F4F" },
        gold: { DEFAULT: "#D8B25C", soft: "#E8D9AE" },
        ink: "#F3F6F3",
        muted: "#8B958E",
      },
      fontFamily: {
        display: ["BebasNeue_400Regular"],
        body: ["Cairo_400Regular"],
        bold: ["Cairo_700Bold"],
      },
    },
  },
  plugins: [],
};
