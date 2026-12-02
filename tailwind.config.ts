import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        slate: {50:"#F7F6F2",100:"#ECEAE2",200:"#DCE4D5",300:"#B9C4B0",400:"#8D9B83",500:"#66745F",600:"#4D624B",700:"#404C3E",800:"#303B2F",900:"#30352E"},
        orange: {50:"#F1F4ED",100:"#DCE4D5",200:"#C7D3C0",300:"#ADBCA3",400:"#8D9B83",500:"#4D624B",600:"#40563E",700:"#374B35",800:"#303F2E",900:"#283426"},
        brand: {
          50: "#fff7ed",
          100: "#ffedd5",
          200: "#fed7aa",
          300: "#fdba74",
          400: "#fb923c",
          500: "#f97316",
          600: "#ea580c",
          700: "#c2410c",
          800: "#9a3412",
          900: "#7c2d12",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        display: ["Plus Jakarta Sans", "Inter", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
