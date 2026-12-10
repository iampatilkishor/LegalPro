"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Building2, CalendarClock, FilePen, History, IndianRupee, Landmark,
  KeyRound, LayoutDashboard, ListChecks, LogOut, Menu, Stamp, UserCog, Users, X,
} from "lucide-react";
import { signOut } from "@/lib/actions/auth";

const ICONS = {
  Building2, CalendarClock, FilePen, History, IndianRupee, Landmark,
  LayoutDashboard, ListChecks, Stamp, UserCog, Users,
};

/** sections = NAV already filtered to what this user's role can see */
export default function Sidebar({ sections, user, roleLabel }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const isActive = (href) => pathname === href || pathname.startsWith(href + "/");

  const nav = (
    <nav className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-4 py-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-sm font-semibold text-white">
          LP
        </div>
        <span className="font-semibold">LegalPro</span>
      </div>

      <div className="flex-1 space-y-6 overflow-y-auto px-3 pb-4">
        {sections.map((section) => (
          <div key={section.title}>
            {sections.length > 1 && (
              <p className="px-2 pb-1 text-xs font-medium uppercase tracking-wide text-slate-400">
                {section.title}
              </p>
            )}
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = ICONS[item.icon];
                const active = isActive(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className={`flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm ${
                        active
                          ? "bg-brand-50 font-medium text-brand-700"
                          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                      }`}
                    >
                      {Icon && <Icon size={17} strokeWidth={1.75} />}
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-slate-200 p-3">
        <div className="px-2 pb-2">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <p className="text-xs text-slate-500">{roleLabel}</p>
        </div>
        <Link
          href="/reset-password"
          className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-sm text-slate-600 hover:bg-slate-100"
        >
          <KeyRound size={17} strokeWidth={1.75} />
          Change password
        </Link>
        <form action={signOut}>
          <button className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-sm text-slate-600 hover:bg-slate-100">
            <LogOut size={17} strokeWidth={1.75} />
            Sign out
          </button>
        </form>
      </div>
    </nav>
  );

  return (
    <>
      {/* Mobile top bar */}
      <div className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden">
        <span className="font-semibold">LegalPro</span>
        <button onClick={() => setOpen(true)} aria-label="Open menu" className="rounded-md p-1.5 hover:bg-slate-100">
          <Menu size={20} />
        </button>
      </div>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-30 md:hidden">
          <div className="absolute inset-0 bg-slate-900/30" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 bg-white shadow-xl">
            <button
              onClick={() => setOpen(false)}
              aria-label="Close menu"
              className="absolute right-3 top-4 rounded-md p-1.5 hover:bg-slate-100"
            >
              <X size={18} />
            </button>
            {nav}
          </aside>
        </div>
      )}

      {/* Desktop */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r border-slate-200 bg-white md:block">
        {nav}
      </aside>
    </>
  );
}
