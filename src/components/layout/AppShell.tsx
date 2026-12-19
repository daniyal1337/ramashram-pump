"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, ChevronDown, Grid2x2, Lock, LogOut, RotateCcw, ShieldCheck } from "lucide-react";
import { useApp, roleName } from "@/store/app-store";
import {
  BOTTOM_NAV,
  GROUPS,
  NAV,
  ROLE_LABEL,
  canAccess,
  moduleFor,
  navFor,
} from "@/components/layout/nav";
import { Avatar, Pill } from "@/components/shared/kit";
import { useHydrated } from "@/hooks/use-hydrated";
import { cn } from "@/lib/utils";
import { TODAY } from "@/data/mock";
import { formatDate, formatWeekday, formatClock } from "@/lib/format";
import { alerts as getAlerts, employeeName } from "@/lib/domain/selectors";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import type { Role, ShiftId } from "@/data/types";

function Brand({ compact }: { compact?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground">
        <svg
          viewBox="0 0 24 24"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16" />
          <path d="M3 21h12" />
          <path d="M7 7h4v4H7z" />
          <path d="M14 9h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V8l-3-3" />
        </svg>
      </span>
      {!compact && (
        <span className="leading-tight">
          <span className="block text-[13px] font-bold tracking-wide">RAMASHRAM</span>
          <span className="block text-[10px] font-medium uppercase tracking-[0.14em] opacity-70">
            Petrol Pump Manager
          </span>
        </span>
      )}
    </Link>
  );
}

function useAlerts() {
  const s = useApp();
  return React.useMemo(() => getAlerts(s).filter((a) => canAccess(s.role, a.to, s.caSelfId)), [s]);
}

function Notifications() {
  const all = useAlerts();
  const read = useApp((s) => s.readNotifications);
  const mark = useApp((s) => s.markNotificationsRead);
  const role = useApp((s) => s.role);
  const caSelf = useApp((s) => s.caSelfId);
  const activity = useApp((s) => s.activity).filter((a) => canAccess(role, a.to, caSelf));
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const unread = all.filter((a) => !read.includes(a.id)).length;
  const go = (id: string, to: string) => {
    mark([id]);
    setOpen(false);
    router.push(to);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          className="relative grid size-9 place-items-center rounded-lg text-current hover:bg-foreground/5"
          aria-label={`Notifications, ${unread} unread`}
        >
          <Bell className="size-5" />
          {unread > 0 && (
            <span className="num absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold leading-4 text-danger-foreground">
              {unread}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,380px)] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <span className="text-sm font-semibold">Notifications</span>
          {unread > 0 && (
            <button
              className="text-xs font-medium text-accent"
              onClick={() => mark(all.map((a) => a.id))}
            >
              Mark all read
            </button>
          )}
        </div>
        <div className="max-h-[60vh] overflow-y-auto">
          {all.map((a) => (
            <button
              key={a.id}
              onClick={() => go(a.id, a.to)}
              className={cn(
                "flex w-full gap-3 border-b px-4 py-3 text-left hover:bg-muted/60",
                !read.includes(a.id) && "bg-accent-soft/40",
              )}
            >
              <span
                className={cn(
                  "mt-1.5 size-2 shrink-0 rounded-full",
                  a.level === "danger"
                    ? "bg-danger"
                    : a.level === "warning"
                      ? "bg-warning"
                      : "bg-accent",
                )}
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-foreground">{a.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{a.detail}</span>
              </span>
            </button>
          ))}
          <div className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Recent activity
          </div>
          {activity.slice(0, 5).map((a) => (
            <button
              key={a.id}
              onClick={() => go(a.id, a.to)}
              className="flex w-full gap-3 px-4 py-2 text-left hover:bg-muted/60"
            >
              <span className="num w-14 shrink-0 text-xs text-muted-foreground">
                {formatClock(a.time.slice(11, 16))}
              </span>
              <span className="text-xs text-foreground">{a.text}</span>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function RoleMenu({ dark }: { dark?: boolean }) {
  const role = useApp((s) => s.role);
  const setRole = useApp((s) => s.setRole);
  const reset = useApp((s) => s.reset);
  const caName = useApp((s) => employeeName(s, s.caSelfId));
  const router = useRouter();
  const name = role === "ca" ? caName : roleName(role);
  const pick = (r: Role) => {
    setRole(r);
    router.push("/");
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className={cn(
            "flex items-center gap-2 rounded-lg py-1 pl-1 pr-2",
            dark ? "hover:bg-sidebar-accent" : "hover:bg-foreground/5",
          )}
        >
          <Avatar name={name} size="sm" />
          <span className="hidden text-left leading-tight sm:block">
            <span className="block text-xs font-semibold">{name}</span>
            <span className="block text-[10px] opacity-70">{ROLE_LABEL[role]} view</span>
          </span>
          <ChevronDown className="size-3.5 opacity-60" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          Preview the app as
        </DropdownMenuLabel>
        {(["owner", "manager", "cashier", "ca"] as Role[]).map((r) => (
          <DropdownMenuItem
            key={r}
            onClick={() => pick(r)}
            className="flex items-center justify-between"
          >
            <span>
              {ROLE_LABEL[r]}
              <span className="ml-1 text-xs text-muted-foreground">
                · {r === "ca" ? caName : roleName(r)}
              </span>
            </span>
            {r === role && <ShieldCheck className="size-4 text-success" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => reset()}>
          <RotateCcw className="size-4" /> Reset demo data
        </DropdownMenuItem>
        <DropdownMenuItem disabled>
          <LogOut className="size-4" /> Sign out (demo)
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ShiftSwitch({ className }: { className?: string }) {
  const shift = useApp((s) => s.currentShift);
  const set = useApp((s) => s.setCurrentShift);
  const shifts = useApp((s) => s.shifts);
  return (
    <div
      className={cn("inline-flex rounded-lg bg-muted p-0.5", className)}
      role="tablist"
      aria-label="Shift"
    >
      {shifts.map((sh) => (
        <button
          key={sh.id}
          role="tab"
          aria-selected={shift === sh.id}
          title={`${sh.name} (${sh.start}–${sh.end})`}
          onClick={() => set(sh.id as ShiftId)}
          className={cn(
            "rounded-md px-2.5 py-1 text-xs font-semibold transition-colors",
            shift === sh.id
              ? "bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          S{sh.id}
          <span className="ml-1 hidden font-normal text-muted-foreground lg:inline">
            {sh.start}–{sh.end}
          </span>
        </button>
      ))}
    </div>
  );
}

function Sidebar() {
  const role = useApp((s) => s.role);
  const caSelf = useApp((s) => s.caSelfId);
  const pathname = usePathname();
  const items = navFor(role);
  const active = moduleFor(pathname)?.key;
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-sidebar text-sidebar-foreground lg:flex">
      <div className="flex h-16 items-center px-5 text-sidebar-accent-foreground">
        <Brand />
      </div>
      <nav className="flex-1 overflow-y-auto overscroll-contain px-3 pb-4 [scrollbar-color:var(--sidebar-border)_transparent] [scrollbar-width:thin]">
        {GROUPS.map((g) => {
          const list = items.filter((i) => i.group === g);
          if (!list.length) return null;
          return (
            <div key={g} className="mt-4">
              <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] opacity-50">
                {g}
              </div>
              {list.map((i) => (
                <Link
                  key={i.key}
                  href={role === "ca" && i.key === "ca" ? `/ca/${caSelf}` : i.to}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors",
                    active === i.key
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                  )}
                >
                  <i.icon className={cn("size-4", active === i.key && "text-sidebar-primary")} />
                  {role === "ca" && i.key === "ca" ? "My Profile" : i.label}
                </Link>
              ))}
            </div>
          );
        })}
      </nav>
      <div className="border-t border-sidebar-border px-5 py-3 text-[10px] leading-relaxed opacity-60">
        Complete Control. Every Tank.
        <br />
        Every Pump. Every Transaction.
      </div>
    </aside>
  );
}

function BottomNav() {
  const role = useApp((s) => s.role);
  const pathname = usePathname();
  const active = pathname === "/more" ? "more" : moduleFor(pathname)?.key;
  const items = BOTTOM_NAV[role].map((k) => NAV.find((n) => n.key === k)!).filter(Boolean);
  const inMore = active && active !== "more" && !BOTTOM_NAV[role].includes(active);
  return (
    <nav className="safe-bottom no-print fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 backdrop-blur lg:hidden">
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {items.map((i) => (
          <Link
            key={i.key}
            href={i.to}
            className={cn(
              "flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium",
              active === i.key ? "text-primary" : "text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "grid h-7 w-12 place-items-center rounded-full transition-colors",
                active === i.key && "bg-primary-soft",
              )}
            >
              <i.icon className="size-5" />
            </span>
            {i.short}
          </Link>
        ))}
        <Link
          href="/more"
          className={cn(
            "flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium",
            active === "more" || inMore ? "text-primary" : "text-muted-foreground",
          )}
        >
          <span
            className={cn(
              "grid h-7 w-12 place-items-center rounded-full",
              (active === "more" || inMore) && "bg-primary-soft",
            )}
          >
            <Grid2x2 className="size-5" />
          </span>
          More
        </Link>
      </div>
    </nav>
  );
}

function StatusChip() {
  const shift = useApp((s) => s.currentShift);
  const closed = useApp((s) => s.dayClose.closed);
  return closed ? (
    <Pill tone="muted" dot>
      Day closed
    </Pill>
  ) : (
    <Pill tone="success" dot>
      Open · Shift {shift} running
    </Pill>
  );
}

function NoAccess() {
  const role = useApp((s) => s.role);
  const setRole = useApp((s) => s.setRole);
  return (
    <div className="mx-auto mt-16 max-w-sm rounded-xl border bg-card p-6 text-center shadow-card">
      <span className="mx-auto grid size-11 place-items-center rounded-full bg-warning-soft text-warning-foreground">
        <Lock className="size-5" />
      </span>
      <h1 className="mt-3 text-base font-semibold">Not available in {ROLE_LABEL[role]} view</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        This section is hidden for this role. Switch back to Owner to see everything.
      </p>
      <div className="mt-4 flex justify-center gap-2">
        <Button variant="outline" asChild>
          <Link href="/">Go home</Link>
        </Button>
        <Button onClick={() => setRole("owner")}>Switch to Owner</Button>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const role = useApp((s) => s.role);
  const caSelf = useApp((s) => s.caSelfId);
  const name = useApp((s) => s.settings.name);
  const pathname = usePathname();
  // Station data is dated "today", so pages render in the browser only: prerendered
  // HTML would carry the build date and fail to hydrate on any later day.
  const hydrated = useHydrated();
  const allowed = canAccess(role, pathname, caSelf);
  return (
    <div className="min-h-dvh bg-background">
      <Sidebar />
      <div className="lg:pl-60">
        {/* Mobile header */}
        <header className="no-print sticky top-0 z-20 bg-primary text-primary-foreground lg:hidden">
          <div className="flex h-14 items-center justify-between gap-2 px-4">
            <Brand compact />
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-[13px] font-semibold">{name}</div>
              <div className="truncate text-[11px] opacity-75">
                {hydrated ? `${formatWeekday(TODAY)}, ${formatDate(TODAY)}` : "\u00a0"}
              </div>
            </div>
            <Notifications />
            <RoleMenu />
          </div>
        </header>
        {/* Desktop header */}
        <header className="no-print sticky top-0 z-20 hidden h-16 items-center justify-between gap-4 border-b bg-card/90 px-6 backdrop-blur lg:flex">
          <div className="leading-tight">
            <div className="text-sm font-semibold">{name}</div>
            <div className="text-xs text-muted-foreground">
              {hydrated ? `${formatWeekday(TODAY)}, ${formatDate(TODAY)}` : "\u00a0"}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <StatusChip />
            <ShiftSwitch />
            <Notifications />
            <RoleMenu />
          </div>
        </header>
        {role !== "owner" && (
          <div className="no-print flex items-center justify-center gap-2 bg-warning-soft px-4 py-1.5 text-xs text-warning-foreground">
            Previewing as <b>{ROLE_LABEL[role]}</b>. Permissions here are a preview only.
          </div>
        )}
        <main className="mx-auto max-w-[1400px] px-4 pb-28 pt-4 md:px-6 lg:pb-10 lg:pt-6">
          {hydrated && (allowed ? children : <NoAccess />)}
        </main>
      </div>
      <BottomNav />
    </div>
  );
}
