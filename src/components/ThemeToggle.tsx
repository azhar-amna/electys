"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export default function ThemeToggle() {
  const [isDark, setIsDark] = useState(true);

  useEffect(() => {
    const savedTheme = localStorage.getItem("electys-theme");
    const theme = savedTheme || "dark";

    document.documentElement.setAttribute("data-theme", theme);
    setIsDark(theme === "dark");
  }, []);

  const toggleTheme = () => {
    const newTheme = isDark ? "light" : "dark";

    document.documentElement.setAttribute("data-theme", newTheme);
    localStorage.setItem("electys-theme", newTheme);

    setIsDark(!isDark);
  };

  return (
    <button
      onClick={toggleTheme}
      aria-label="Toggle theme"
      title="Toggle theme"
      className="flex items-center gap-2 rounded-full border border-[var(--border)] px-3 py-2 hover:opacity-80"
    >
      {isDark ? <Sun size={19} /> : <Moon size={19} />}

      <span className="text-sm font-medium">
        {isDark ? "Dark" : "Light"}
      </span>
    </button>
  );
}
