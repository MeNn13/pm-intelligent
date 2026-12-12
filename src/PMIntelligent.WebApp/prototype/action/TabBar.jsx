import { TabBar as GlisseTabBar } from "glisse";

export function TabBar({ className, ...props }) {
  return <GlisseTabBar {...props} className={["app-tabs", className].filter(Boolean).join(" ")} />;
}
