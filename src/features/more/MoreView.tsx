"use client";

import Link from "next/link";
import { useApp } from "@/store/app-store";
import { GROUPS, navFor } from "@/components/layout/nav";

export function MoreView() {
  const role = useApp((s) => s.role);
  const items = navFor(role);
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="mb-4 text-xl font-semibold">All modules</h1>
      {GROUPS.map((g) => {
        const list = items.filter((i) => i.group === g);
        if (!list.length) return null;
        return (
          <div key={g} className="mb-5">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {g}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {list.map((i) => (
                <Link
                  key={i.key}
                  href={i.to}
                  className="flex flex-col items-center gap-1.5 rounded-xl border bg-card p-3 text-center text-xs font-medium shadow-card"
                >
                  <i.icon className="size-5 text-primary" />
                  {i.short}
                </Link>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
