"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ROUTES } from "@/lib/constants";
import { extractAuthUser, getCurrentUser, logoutUser } from "@/lib/api/auth";
import { getUserInitials, resolveHeaderWorkspace } from "@/lib/learner-adapters";
import type { User } from "@/types/auth";
import { LayoutGrid, LogOut, Search, Sparkles, User as UserIcon } from "lucide-react";
import { ChatDrawer } from "@/components/ai/chat-drawer";
import { NotificationBell } from "@/components/layout/notification-bell";

interface NavItem {
  label: string;
  href: string;
  isActive: boolean;
}

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [imgError, setImgError] = React.useState(false);
  const [isAiDrawerOpen, setIsAiDrawerOpen] = React.useState(false);
  const [currentUser, setCurrentUser] = React.useState<User | null>(null);
  const [savedRole, setSavedRole] = React.useState<string | null>(null);

  React.useEffect(() => {
    setImgError(false);
  }, [currentUser?.avatarUrl]);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  React.useEffect(() => {
    let active = true;
    if (typeof window !== "undefined") {
      setSavedRole(localStorage.getItem("edupulse_role"));
    }
    getCurrentUser()
      .then((res) => {
        if (!active) return;
        const user = extractAuthUser(res);
        setCurrentUser(user);
        if (user && typeof window !== "undefined") {
          const uiRole = user.role === "student" ? "learner" : user.role;
          localStorage.setItem("edupulse_role", uiRole);
          setSavedRole(uiRole);
        }
      })
      .catch(() => {
        if (!active) return;
        setCurrentUser(null);
      });
    return () => {
      active = false;
    };
  }, [pathname]);

  React.useEffect(() => {
    const handleOpenAiDrawer = () => setIsAiDrawerOpen(true);
    window.addEventListener("edupulse:open-ai-drawer", handleOpenAiDrawer);
    return () => {
      window.removeEventListener("edupulse:open-ai-drawer", handleOpenAiDrawer);
    };
  }, []);

  const handleLogout = async () => {
    try {
      await logoutUser();
    } catch {
      // Clear local session state even if network request fails
    }
    if (typeof window !== "undefined") {
      localStorage.removeItem("edupulse_role");
      localStorage.removeItem("edupulse_user");
    }
    setSavedRole(null);
    setCurrentUser(null);
    /* router.push(ROUTES.LOGIN); */
    router.push(ROUTES.PORTAL);
  };

  // Dedicated auth pages use their own specialized layout/header
  if (pathname === "/register" || pathname === "/forgot") {
    return null;
  }

  // Detect current workspace context by path and active user role
  const effectiveRole = currentUser?.role || savedRole;
  const activeWorkspace = resolveHeaderWorkspace(pathname, effectiveRole);
  const isPortalPage = activeWorkspace === "portal";
  const isAdminWorkspace = activeWorkspace === "admin";
  const isAdminPage = pathname === "/admin" || pathname?.startsWith("/admin/");
  const isInstructorWorkspace = activeWorkspace === "instructor";

  // Dynamic Navigation Items based on Workspace
  let navItems: NavItem[] = [];
  let workspaceTheme = {
    badgeBg: "bg-[#2563eb]",
    badgeText: "Learner",
    activeBg: "bg-[#eff4ff] text-[#2563eb]",
  };

  if (isAdminWorkspace) {
    workspaceTheme = {
      badgeBg: "bg-[#0b1c30]",
      badgeText: "Admin",
      activeBg: "bg-[#f1f5f9] text-[#0b1c30] font-bold border border-[#cbd5e1]",
    };
    navItems = [
      { label: "Overview", href: ROUTES.ADMIN.OVERVIEW, isActive: pathname === "/admin" },
      { label: "Users", href: ROUTES.ADMIN.USERS, isActive: pathname.startsWith("/admin/users") },
      { label: "Courses", href: ROUTES.ADMIN.COURSES, isActive: pathname.startsWith("/admin/courses") },
      { label: "Reports", href: ROUTES.ADMIN.REPORTS, isActive: pathname.startsWith("/admin/reports") },
      { label: "Audit Logs", href: ROUTES.ADMIN.LOGS, isActive: pathname.startsWith("/admin/logs") },
    ];
  } else if (isInstructorWorkspace) {
    workspaceTheme = {
      badgeBg: "bg-[#006a61]",
      badgeText: "Instructor",
      activeBg: "bg-[#e6f7f5] text-[#006a61] font-bold border border-[#99ded7]",
    };
    navItems = [
      { label: "Dashboard", href: ROUTES.INSTRUCTOR.OVERVIEW, isActive: pathname === "/instructor" },
      {
        label: "My Courses",
        href: ROUTES.INSTRUCTOR.COURSES,
        isActive: pathname === "/instructor/courses" || (pathname.startsWith("/instructor/courses/") && pathname !== "/instructor/courses/create"),
      },
      { label: "Submissions", href: ROUTES.INSTRUCTOR.SUBMISSIONS, isActive: pathname.startsWith("/instructor/submissions") },
      { label: "+ Create Course", href: ROUTES.INSTRUCTOR.CREATE_COURSE, isActive: pathname === "/instructor/courses/create" },
    ];
  } else if (!isPortalPage) {
    // Default Learner Workspace
    const isCourseLearnPage = /^\/courses\/[^/]+\/learn(?:\/|$)/.test(pathname || "");
    /*
    navItems = [
      { label: "Home", href: ROUTES.HOME, isActive: pathname === "/" },
      { label: "Catalog", href: ROUTES.COURSES, isActive: pathname === "/courses" || pathname?.startsWith("/courses/") },
      { label: "My Learning", href: "/my-learning", isActive: pathname?.startsWith("/my-learning") },
      { label: "Assignments", href: ROUTES.ASSIGNMENTS, isActive: pathname?.startsWith("/assignments") },
      { label: "Analytics", href: ROUTES.ANALYTICS, isActive: pathname?.startsWith("/analytics") },
    ];
    */
    navItems = [
      { label: "Home", href: ROUTES.HOME, isActive: pathname === "/" },
      {
        label: "Catalog",
        href: ROUTES.COURSES,
        isActive: (pathname === "/courses" || Boolean(pathname?.startsWith("/courses/"))) && !isCourseLearnPage,
      },
      {
        label: "My Learning",
        href: isCourseLearnPage ? pathname : "/my-learning",
        isActive: Boolean(pathname?.startsWith("/my-learning")) || isCourseLearnPage,
      },
      { label: "Assignments", href: ROUTES.ASSIGNMENTS, isActive: pathname?.startsWith("/assignments") },
      { label: "Analytics", href: ROUTES.ANALYTICS, isActive: pathname?.startsWith("/analytics") },
    ];
  }

  return (
    <>
      <header
        data-component="Header"
        className="header__container_01 sticky top-0 z-40 w-full border-b border-[#e2e8f0] bg-[#ffffff]/95 backdrop-blur-md select-none"
      >
        <div className="header__content_01 mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          {/* Left: Brand & Dynamic Navigation Tabs */}
          <div className="header__left_01 flex items-center gap-3 sm:gap-4 lg:gap-6 shrink-0">
            {/* Logo as Clickable Link Button */}
            <Link
              href={
                isAdminWorkspace
                  ? ROUTES.ADMIN.OVERVIEW
                  : isInstructorWorkspace
                  ? ROUTES.INSTRUCTOR.OVERVIEW
                  : ROUTES.HOME
              }
              className="header__logo-btn_01 group inline-flex items-center gap-2 outline-none focus-visible:ring-2 focus-visible:ring-[#2563eb] rounded-lg cursor-pointer shrink-0"
            >
              <div
                className={`header__logo-icon_01 h-7 w-7 rounded-full ${
                  isAdminWorkspace
                    ? "bg-[#0b1c30]"
                    : isInstructorWorkspace
                    ? "bg-[#006a61]"
                    : "bg-[#2563eb]"
                } flex items-center justify-center text-white font-display font-bold text-sm shadow-sm group-hover:scale-105 transition-transform shrink-0`}
              >
                E
              </div>
              <span className="header__logo-text_01 font-display font-bold text-lg text-[#0b1c30] tracking-tight group-hover:text-[#2563eb] transition-colors whitespace-nowrap">
                EduPulse
              </span>
            </Link>

            {/* Workspace Context Badge */}
            {(isAdminWorkspace || isInstructorWorkspace) && (
              <span
                className={`header__workspace-badge_01 hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider text-white ${workspaceTheme.badgeBg} shadow-2xs`}
              >
                {workspaceTheme.badgeText}
              </span>
            )}

            {/* Navigation Links with Active State */}
            <nav className="header__nav_01 hidden md:flex items-center gap-1 text-sm font-medium shrink-0">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`header__nav-link_01 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    item.isActive
                      ? workspaceTheme.activeBg
                      : "text-[#434655] hover:text-[#0b1c30] hover:bg-[#f8f9ff]"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>

          {/* Right: Portal Switcher, Search, Notifications, AI Assistant & Avatar */}
          <div className="header__right_01 flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Universal Portal Switcher Button */}
            <Link
              href={ROUTES.PORTAL}
              data-testid="header-portal-switcher"
              className={`header__portal-btn_01 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all border cursor-pointer active:scale-95 ${
                isPortalPage
                  ? "bg-[#2563eb] text-white border-[#2563eb] shadow-xs"
                  : "bg-[#f8f9ff] text-[#434655] border-[#e2e8f0] hover:text-[#0b1c30] hover:bg-[#eff4ff] hover:border-[#bfdbfe]"
              }`}
              /* title="Chuyển Cổng / Switch Portal" */
              title="Switch Portal"
            >
              <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Portals</span>
            </Link>

            {/* Search Input hidden on Student navbar
            {!isAdminWorkspace && !isInstructorWorkspace && !isPortalPage && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmed = searchQuery.trim();
                  router.push(
                    trimmed
                      ? `${ROUTES.COURSES}?search=${encodeURIComponent(trimmed)}`
                      : ROUTES.COURSES,
                  );
                }}
                className="header__search_01 relative hidden lg:flex items-center shrink min-w-0"
              >
                <Search className="header__search-icon_01 absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#737686] pointer-events-none shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search courses, skills..."
                  aria-label="Search courses"
                  className="header__search-input_01 h-9.5 w-36 md:w-44 lg:w-52 xl:w-60 rounded-full border border-[#e2e8f0] bg-[#f8f9ff] pl-10 pr-11 text-xs text-[#0b1c30] placeholder:text-[#737686] focus:border-[#2563eb] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 transition-all shrink"
                />
                <kbd className="header__search-kbd_01 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none select-none rounded border border-[#c3c6d7] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#737686] shadow-2xs shrink-0">
                  ⌘K
                </kbd>
              </form>
            )}
            */}

            {/* Notification Bell Button */}
            <NotificationBell
              key={isAdminPage ? `admin-${currentUser?.id ?? ""}` : "default"}
              isAuthenticated={Boolean(currentUser)}
              allowDemoFallback={!isAdminPage}
            />

            {/* AI Assistant Icon Button (Learner & Instructor workspaces) */}
            {!isAdminWorkspace && (
              <button
                type="button"
                onClick={() => setIsAiDrawerOpen((prev) => !prev)}
                className="header__ai-btn_01 relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#004d44] hover:bg-[#003d36] text-white shadow-xs transition-all cursor-pointer active:scale-95"
                title="AI Assistant"
                aria-label="AI Assistant"
              >
                <Sparkles className="h-4.5 w-4.5" />
              </button>
            )}

            {/* Quick Auth Links: Sign In & Register or Active Session Sign Out */}
            <div className="header__auth-links_01 hidden sm:flex items-center gap-1.5 border-l border-[#e2e8f0] pl-2.5 shrink-0">
              {currentUser ? (
                <>
                  <span className="px-2.5 py-1 rounded-full bg-[#f8f9ff] border border-[#e2e8f0] text-[11px] font-semibold text-[#0b1c30] max-w-[140px] truncate">
                    {currentUser.fullName || currentUser.email}
                  </span>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="header__logout-btn_01 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 text-[#ba1a1a] hover:bg-red-50 transition-colors cursor-pointer"
                    title="Sign Out"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign Out</span>
                  </button>
                </>
              ) : (
                <>
                  {pathname !== ROUTES.LOGIN && (
                    <Link
                      href={ROUTES.LOGIN}
                      className="header__signin-link_01 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 text-[#434655] hover:text-[#0b1c30] hover:bg-[#f8f9ff] transition-colors"
                    >
                      Sign In
                    </Link>
                  )}
                  {/*
                  {pathname !== ROUTES.PORTAL && pathname !== ROUTES.LOGIN && (
                    <Link
                      href={ROUTES.PORTAL}
                      className="header__signin-link_01 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 text-[#434655] hover:text-[#0b1c30] hover:bg-[#f8f9ff] transition-colors"
                    >
                      Sign In
                    </Link>
                  )}
                  */}
                  <Link
                    href={ROUTES.REGISTER}
                    className="header__register-btn_01 px-3.5 py-1.5 rounded-full bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-bold whitespace-nowrap shrink-0 shadow-xs transition-all active:scale-95"
                  >
                    Register
                  </Link>
                </>
              )}
            </div>

            {/* User Profile Avatar Button (Only rendered when authenticated) */}
            {currentUser && (
              <Link href={ROUTES.PROFILE} className="shrink-0">
                <button
                  type="button"
                  className="header__avatar-btn_01 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#dce9ff] bg-[#eff4ff] text-[#2563eb] hover:bg-[#dce9ff]/70 transition-all cursor-pointer active:scale-95"
                  title={currentUser.fullName || "View Profile"}
                  aria-label={currentUser.fullName || "View Profile"}
                >
                  <UserIcon className="h-[18px] w-[18px]" />
                </button>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Slide-out AI Sidebar Chat Drawer */}
      <ChatDrawer
        isOpen={isAiDrawerOpen}
        onClose={() => setIsAiDrawerOpen(false)}
      />
    </>
  );
}
