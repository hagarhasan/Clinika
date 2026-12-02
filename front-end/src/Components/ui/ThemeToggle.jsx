import { Check, Moon, Sun } from "lucide-react";
import { useTheme } from "../../context/ThemeContext";

export default function ThemeToggle({ className = "", size = 18, variant = "button" }) {
  const { theme, isDark, toggleTheme, setTheme } = useTheme();

  if (variant === "menu") {
    return (
      <div className={`clinika-theme-selector ${className}`} role="group" aria-label="Appearance">
        <span className="clinika-theme-selector__label">Appearance</span>
        <div className="clinika-theme-selector__options">
          <button
            type="button"
            className={`clinika-theme-option ${theme === "light" ? "is-active" : ""}`}
            onClick={() => setTheme("light")}
            aria-pressed={theme === "light"}
          >
            <Sun size={size} />
            <span>Light</span>
            {theme === "light" && <Check size={14} className="clinika-theme-option__check" />}
          </button>
          <button
            type="button"
            className={`clinika-theme-option ${theme === "dark" ? "is-active" : ""}`}
            onClick={() => setTheme("dark")}
            aria-pressed={theme === "dark"}
          >
            <Moon size={size} />
            <span>Dark</span>
            {theme === "dark" && <Check size={14} className="clinika-theme-option__check" />}
          </button>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      className={`clinika-theme-toggle ${className}`}
      onClick={toggleTheme}
      title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
      aria-label={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
    >
      {isDark ? (
        <Sun size={size} className="text-warning" />
      ) : (
        <Moon size={size} className="text-secondary" />
      )}
    </button>
  );
}
