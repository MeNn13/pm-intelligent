import {
  ScrollArea,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "glisse";
import { Button, SidebarTrigger } from "../action/index.js";
import { Icon } from "./Icon.jsx";
import { Avatar } from "../tasks/TaskControls.jsx";

export function WorkspaceBrand() {
  return (
    <span className="navigation-brand">
      <span className="brand-mark">
        <Icon name="brand" />
      </span>
      <strong>PM Intelligent</strong>
    </span>
  );
}

export function WorkspaceNavigation({ view, onSelect, account, isAdmin, hasTasks }) {
  const { open, isMobile, openMobile, setOpenMobile } = useSidebar();
  const menuLabel = (isMobile ? openMobile : open)
    ? "Скрыть боковое меню"
    : "Показать боковое меню";
  return (
    <Sidebar aria-label="Разделы" value={view} onValueChange={onSelect}>
      <SidebarHeader className="navigation-header">
        <button
          type="button"
          className="navigation-home"
          aria-label="PM Intelligent — главная страница"
          onClick={() => {
            onSelect("home");
            if (isMobile) setOpenMobile(false);
          }}
          aria-current={view === "home" ? "page" : undefined}
        >
          <WorkspaceBrand />
        </button>
        <SidebarTrigger
          className="navigation-trigger"
          data-glisse-refraction="off"
          icon={<Icon name="sidebar" />}
          aria-label={menuLabel}
          title={menuLabel}
        />
      </SidebarHeader>
      <ScrollArea className="navigation-scroll">
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                {[
                  ["projects", "Проекты"],
                  ...(hasTasks
                    ? [
                        ["allIssues", "Задачи"],
                        ["sprint", "Спринт"],
                      ]
                    : []),
                ].map(([value, name]) => (
                  <SidebarMenuItem key={value}>
                    <SidebarMenuButton
                      value={value}
                      isActive={
                        view === value ||
                        (value === "projects" && view === "product") ||
                        (value === "allIssues" && view === "issues")
                      }
                      size="lg"
                    >
                      <Icon name={value} />
                      <span>{name}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
      </ScrollArea>
      <SidebarFooter className="navigation-footer">
        <button
          type="button"
          className="navigation-account"
          aria-label="Настройки аккаунта"
          aria-current={view === "account" ? "page" : undefined}
          title={account.name}
          onClick={() => {
            onSelect("account");
            if (isMobile) setOpenMobile(false);
          }}
        >
          <Avatar name={account.name} />
          <strong>{account.name}</strong>
        </button>
        {isAdmin && (
          <Button
            size="sm"
            icon={<Icon name="settings" />}
            aria-label="Настройки"
            title="Настройки"
            aria-pressed={view === "settings"}
            onClick={() => {
              onSelect("settings");
              if (isMobile) setOpenMobile(false);
            }}
          />
        )}
      </SidebarFooter>
    </Sidebar>
  );
}
