import { Menu } from "../action/index.js";
import { Icon } from "./Icon.jsx";

export const themes = [
  { value: "system", label: "Как в системе" },
  { value: "light", label: "Светлая", icon: "sun" },
  { value: "dark", label: "Тёмная", icon: "moon" },
];

export function ThemeControl({ theme, onChange }) {
  const activeIcon = theme === "dark" ? "moon" : "sun";
  return (
    <Menu
      className="theme-control"
      aria-label="Тема оформления"
      align="end"
      data-glisse-refraction="off"
      icon={<Icon name={activeIcon} />}
      items={themes.map(({ value, label, icon }) => ({
        label,
        icon: <Icon name={icon ?? activeIcon} />,
        onSelect: () => onChange(value),
      }))}
    />
  );
}
