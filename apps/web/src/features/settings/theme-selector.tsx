import { useStore } from "@tanstack/react-store";
import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "#/lib/utils";
import { setTheme, type ThemeMode, uiStore } from "#/stores/ui";

const OPTIONS: Array<{ value: ThemeMode; label: string; icon: typeof Sun; description: string }> = [
  {
    value: "light",
    label: "Light",
    icon: Sun,
    description: "Always use the light theme",
  },
  {
    value: "dark",
    label: "Dark",
    icon: Moon,
    description: "Always use the dark theme",
  },
  {
    value: "system",
    label: "System",
    icon: Monitor,
    description: "Match your device preference",
  },
];

export function ThemeSelector() {
  const theme = useStore(uiStore, (state) => state.theme);

  return (
    <fieldset className="theme-selector">
      <legend className="theme-selector-legend">Appearance</legend>
      <p className="muted tiny">
        Choose light, dark, or follow your system setting. Preference is saved on this device.
      </p>
      <div className="theme-selector-grid">
        {OPTIONS.map((option) => {
          const Icon = option.icon;
          const selected = theme === option.value;
          const id = `theme-${option.value}`;
          return (
            <label
              key={option.value}
              htmlFor={id}
              className={cn("theme-option", selected && "is-selected")}
            >
              <input
                id={id}
                className="sr-only"
                type="radio"
                name="theme"
                value={option.value}
                checked={selected}
                onChange={() => setTheme(option.value)}
              />
              <span className="theme-option-icon" aria-hidden="true">
                <Icon size={18} />
              </span>
              <span className="theme-option-copy">
                <span className="theme-option-label">{option.label}</span>
                <span className="muted tiny">{option.description}</span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
