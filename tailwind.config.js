/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
      },
      // Desktop: every page and admin tab uses this one width, centred beside the sidebar.
      maxWidth: { page: "1200px" },
      colors: {
        canvas: "#F4F6FA", // app background
        ink: "#0F172A", // main text
      },
    },
  },
  plugins: [],
};
