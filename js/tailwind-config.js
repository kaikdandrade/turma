// Turma — configuração compartilhada do Tailwind (CDN). Carregar logo após o script do Tailwind.
tailwind.config = {
  theme: {
    extend: {
      colors: {
        // Cores tiradas da logo
        navy: { DEFAULT: "#0b0449", 900: "#070230", 800: "#0b0449", 700: "#15106b" },
        royal: { DEFAULT: "#0d36ff", 600: "#0d36ff", 500: "#0662ff", 400: "#2f86ff" },
        cyan: { DEFAULT: "#2cf2f9", 300: "#7ff8fc", 400: "#2cf2f9", 500: "#12d3e6" },
        sun: { DEFAULT: "#fdc80a", 300: "#ffe066", 400: "#fdc80a", 500: "#ff9a1f" },
        // Tons neutros puxados para o navy (sem azul-claro)
        sky: { 50: "#f5f6fa", 100: "#eceef5", 200: "#d9dceb" }
      },
      fontFamily: {
        display: ['"Baloo 2"', "system-ui", "sans-serif"],
        sans: ["Inter", "system-ui", "sans-serif"]
      },
      boxShadow: {
        pop: "0 6px 0 0 #0b0449",
        "pop-sm": "0 3px 0 0 #0b0449",
        soft: "0 20px 60px -20px rgba(13,54,255,.35)"
      },
      keyframes: {
        float: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-10px)" } },
        pop: { "0%": { transform: "scale(.85)", opacity: "0" }, "60%": { transform: "scale(1.04)", opacity: "1" }, "100%": { transform: "scale(1)" } }
      },
      animation: {
        float: "float 4s ease-in-out infinite",
        pop: "pop .45s cubic-bezier(.2,.9,.3,1.3) both"
      },
      backgroundImage: {
        "brand": "linear-gradient(135deg, #15106b 0%, #0b0449 55%, #070230 100%)",
        "sunny": "linear-gradient(135deg, #ffe066 0%, #fdc80a 45%, #ff9a1f 100%)"
      }
    }
  }
};
