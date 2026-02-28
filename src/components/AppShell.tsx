"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Shield, LayoutDashboard, LayoutTemplate, BarChart3, Bell, MessageSquare, UserCircle, CreditCard, Lock,
  Settings, LifeBuoy, LogOut, Menu, X, MailWarning,
} from "lucide-react";
import { apiRequest } from "@/lib/api-client";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/templates", label: "Templates", icon: LayoutTemplate },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/messages", label: "Messages", icon: MessageSquare },
  { href: "/profile", label: "Profile", icon: UserCircle },
  { href: "/billing", label: "Billing", icon: CreditCard },
  { href: "/security", label: "Security", icon: Lock },
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/help", label: "Help", icon: LifeBuoy },
];

export function AppShell({
  children, userName, email, emailVerified, unread,
}: { children: React.ReactNode; userName: string; email: string; emailVerified: boolean; unread: number }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [resent, setResent] = useState<string | null>(null);

  async function logout() {
    await apiRequest("/api/v1/auth/logout", { method: "POST" }).catch(() => undefined);
    router.push("/login");
    router.refresh();
  }

  async function resend() {
    try {
      await apiRequest("/api/v1/auth/resend-verification", { method: "POST" });
      setResent("Verification email sent. Check your inbox.");
    } catch {
      setResent("Could not resend right now. Try again in a few minutes.");
    }
  }

  const nav = (
    <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 py-2 space-y-0.5">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            onClick={() => setOpen(false)}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-3 rounded-lg px-3 py-2.5 min-h-[44px] text-sm font-medium transition ${
              active ? "bg-blue-50 text-blue-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <Icon className="h-4 w-4" />
            <span className="flex-1">{label}</span>
            {href === "/notifications" && unread > 0 && (
              <span className="text-xs font-bold bg-blue-600 text-white rounded-full px-2 py-0.5">{unread}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  const sidebar = (
    <div className="flex flex-col h-full">
      <Link href="/dashboard" className="flex items-center gap-2 px-5 h-16 shrink-0">
        <div className="h-9 w-9 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-sm">
          <Shield className="h-5 w-5" />
        </div>
        <span className="text-xl font-bold tracking-tight text-slate-900">Teamly</span>
      </Link>
      {nav}
      <div className="border-t border-slate-200 p-3">
        <div className="px-2 pb-2">
          <div className="text-sm font-semibold text-slate-900 truncate">{userName}</div>
          <div className="text-xs text-slate-500 truncate">{email}</div>
        </div>
        <button onClick={logout} className="w-full flex items-center gap-3 rounded-lg px-3 py-2.5 min-h-[44px] text-sm font-medium text-slate-600 hover:bg-red-50 hover:text-red-600">
          <LogOut className="h-4 w-4" /> Log out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex flex-1 min-h-screen bg-slate-50">
      <aside className="hidden lg:block w-60 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">{sidebar}</aside>

      {open && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div className="w-64 bg-white shadow-xl">{sidebar}</div>
          <button aria-label="Close menu" className="flex-1 bg-slate-900/40" onClick={() => setOpen(false)} />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="lg:hidden bg-white border-b border-slate-200 h-14 px-4 flex items-center justify-between sticky top-0 z-30">
          <button aria-label="Open menu" onClick={() => setOpen(true)} className="p-2 -ml-2 min-h-[44px] min-w-[44px]">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <span className="font-bold text-slate-900">Teamly</span>
          <span className="w-10" />
        </header>

        {!emailVerified && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-amber-900">
            <MailWarning className="h-4 w-4 shrink-0" />
            <span>Verify your email to create API keys and use emailed codes.</span>
            {resent ? (
              <span className="font-medium">{resent}</span>
            ) : (
              <button onClick={resend} className="font-semibold underline underline-offset-2">Resend verification email</button>
            )}
          </div>
        )}

        <main className="flex-1 min-w-0">{children}</main>
      </div>
    </div>
  );
}
