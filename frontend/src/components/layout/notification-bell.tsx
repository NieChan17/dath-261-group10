"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  Check,
  CheckCheck,
  Loader2,
  Trash2,
  X,
} from "lucide-react";
import {
  clearAllReadNotifications,
  deleteNotification,
  getMyNotifications,
  getUnreadNotificationsCount,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from "@/lib/api/notifications";
import {
  DEMO_NOTIFICATIONS,
  formatRelativeTime,
  getNotificationHref,
} from "@/lib/m5-adapters";
import type { NotificationItem } from "@/types/notification";

export interface NotificationBellProps {
  isAuthenticated?: boolean;
  allowDemoFallback?: boolean;
}

/** Header notification bell with live M5 API sync and offline demo fallback. */
export function NotificationBell({ isAuthenticated = false, allowDemoFallback = true }: NotificationBellProps) {
  const router = useRouter();
  const containerRef = React.useRef<HTMLDivElement>(null);
  const latestListRequest = React.useRef(0);

  const [isOpen, setIsOpen] = React.useState(false);
  const [filter, setFilter] = React.useState<"all" | "unread">("all");
  const [dataSource, setDataSource] = React.useState<"api" | "demo" | null>(allowDemoFallback ? "demo" : null);
  const [items, setItems] = React.useState<NotificationItem[]>(allowDemoFallback ? DEMO_NOTIFICATIONS : []);
  const [unreadCount, setUnreadCount] = React.useState<number>(
    allowDemoFallback ? DEMO_NOTIFICATIONS.filter((n) => !n.isRead).length : 0,
  );
  const [isLoading, setIsLoading] = React.useState(false);
  const [listError, setListError] = React.useState(false);
  const [statusNote, setStatusNote] = React.useState<string | null>(null);

  const loadUnreadCount = React.useCallback(async () => {
    if (!isAuthenticated) {
      if (!allowDemoFallback) return;
      setDataSource("demo");
      setItems(DEMO_NOTIFICATIONS);
      setUnreadCount(DEMO_NOTIFICATIONS.filter((n) => !n.isRead).length);
      return;
    }

    try {
      const res = await getUnreadNotificationsCount();
      if (!allowDemoFallback && (!res.success || !Number.isInteger(res.unreadCount) || res.unreadCount < 0)) {
        return;
      }
      if (allowDemoFallback) setDataSource("api");
      setUnreadCount(res.unreadCount ?? 0);
    } catch {
      if (!allowDemoFallback) return;
      setDataSource("demo");
      setItems(DEMO_NOTIFICATIONS);
      setUnreadCount(DEMO_NOTIFICATIONS.filter((n) => !n.isRead).length);
    }
  }, [isAuthenticated, allowDemoFallback]);

  const loadNotifications = React.useCallback(
    async (unreadOnly: boolean) => {
      if (!isAuthenticated) {
        if (allowDemoFallback) setDataSource("demo");
        return;
      }

      const request = ++latestListRequest.current;
      const isCurrent = () => allowDemoFallback || request === latestListRequest.current;
      setIsLoading(true);
      setListError(false);
      setStatusNote(null);
      try {
        const res = await getMyNotifications({
          page: 1,
          limit: 15,
          unreadOnly,
        });
        if (!isCurrent()) return;
        if (!allowDemoFallback && !Array.isArray(res.data)) {
          throw new Error("Invalid notifications list");
        }
        setDataSource("api");
        setItems(Array.isArray(res.data) ? res.data : []);
        setUnreadCount(res.meta?.unreadCount ?? 0);
      } catch {
        if (!isCurrent()) return;
        if (allowDemoFallback) {
          setDataSource("demo");
          setStatusNote("Offline preview mode");
        } else {
          setDataSource(null);
          setItems([]);
          setListError(true);
        }
      } finally {
        if (isCurrent()) setIsLoading(false);
      }
    },
    [isAuthenticated, allowDemoFallback],
  );

  React.useEffect(() => {
    loadUnreadCount();
  }, [loadUnreadCount]);

  React.useEffect(() => {
    if (isOpen) {
      loadNotifications(filter === "unread");
    }
  }, [isOpen, filter, loadNotifications]);

  React.useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const visibleItems = React.useMemo(() => {
    if (dataSource === "api") return items;
    return filter === "unread" ? items.filter((n) => !n.isRead) : items;
  }, [items, dataSource, filter]);

  const handleMarkRead = async (item: NotificationItem, navigate = false) => {
    if (!item.isRead) {
      if (dataSource === "api") {
        try {
          await markNotificationAsRead(item.id);
        } catch {
          // Keep optimistic UI state on transient errors
        }
      }
      setItems((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)),
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    }

    if (navigate) {
      const targetHref = getNotificationHref(item);
      setIsOpen(false);
      if (targetHref) {
        router.push(targetHref);
      }
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    if (dataSource === "api") {
      try {
        await markAllNotificationsAsRead();
      } catch {
        setStatusNote("Could not sync mark-all with server");
      }
    }
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
  };

  const handleDelete = async (item: NotificationItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (dataSource === "api") {
      try {
        await deleteNotification(item.id);
      } catch {
        setStatusNote("Could not delete notification");
        return;
      }
    }
    setItems((prev) => prev.filter((n) => n.id !== item.id));
    if (!item.isRead) {
      setUnreadCount((prev) => Math.max(0, prev - 1));
    }
  };

  const handleClearRead = async () => {
    const hasRead = items.some((n) => n.isRead);
    if (!hasRead) return;
    if (dataSource === "api") {
      try {
        await clearAllReadNotifications();
      } catch {
        setStatusNote("Could not clear read notifications");
        return;
      }
    }
    setItems((prev) => prev.filter((n) => !n.isRead));
  };

  return (
    <div
      ref={containerRef}
      data-component="NotificationBell"
      className="notification-bell__wrapper_01 relative"
    >
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-label="Notifications"
        className="header__bell-btn_01 relative flex h-9 w-9 shrink-0 items-center justify-center text-[#434655] hover:text-[#0b1c30] hover:bg-[#f8f9ff] rounded-full transition-colors cursor-pointer"
        title="Notifications"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="header__bell-badge_01 absolute top-1 right-1 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-[#ba1a1a] text-[10px] font-bold text-white shadow-xs">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Notifications panel"
          className="notification-bell__popover_01 absolute right-0 mt-2 w-80 sm:w-96 rounded-[16px] border border-[#e2e8f0] bg-white shadow-xl z-50 overflow-hidden"
        >
          {/* Header */}
          <div className="notification-bell__header_01 flex items-center justify-between px-4 py-3 border-b border-[#e2e8f0] bg-[#f8f9ff]">
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-bold text-[#0b1c30]">
                Notifications
              </span>
              {dataSource && <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  dataSource === "api"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-100 text-[#434655]"
                }`}
              >
                {dataSource === "api" ? "Live" : "Demo"}
              </span>}
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1 rounded-lg text-[#737686] hover:text-[#0b1c30] hover:bg-white cursor-pointer"
              aria-label="Close notifications"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Filter & Bulk Controls */}
          <div className="notification-bell__controls_01 flex items-center justify-between px-4 py-2 border-b border-[#f1f5f9] text-xs">
            <div className="flex items-center gap-1">
              {(["all", "unread"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize cursor-pointer ${
                    filter === tab
                      ? "bg-[#eff4ff] text-[#2563eb]"
                      : "text-[#737686] hover:text-[#0b1c30]"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={unreadCount === 0 || (!allowDemoFallback && (isLoading || listError))}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563eb] hover:underline disabled:opacity-40 cursor-pointer"
              >
                <CheckCheck className="h-3 w-3" />
                <span>Mark all read</span>
              </button>
              <button
                type="button"
                onClick={handleClearRead}
                disabled={!items.some((n) => n.isRead) || (!allowDemoFallback && isLoading)}
                className="text-[11px] font-medium text-[#737686] hover:text-[#ba1a1a] disabled:opacity-40 cursor-pointer"
              >
                Clear read
              </button>
            </div>
          </div>

          {statusNote && (
            <div className="px-4 py-1.5 bg-amber-50 text-[11px] text-amber-800 border-b border-amber-100">
              {statusNote}
            </div>
          )}

          {/* Notification Items List */}
          <div className="notification-bell__list_01 max-h-80 overflow-y-auto divide-y divide-[#f1f5f9]">
            {isLoading ? (
              <div className="flex items-center justify-center py-8 gap-2 text-xs text-[#737686]">
                <Loader2 className="h-4 w-4 animate-spin text-[#2563eb]" />
                <span>Loading notifications...</span>
              </div>
            ) : listError ? (
              <div className="space-y-2 px-4 py-6 text-center">
                <p role="alert" className="text-sm font-medium text-destructive">Could not load notifications.</p>
                <button
                  type="button"
                  onClick={() => loadNotifications(filter === "unread")}
                  className="rounded-md border border-input px-3 py-1.5 text-xs font-medium hover:bg-muted"
                >
                  Retry
                </button>
              </div>
            ) : !dataSource ? null : visibleItems.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-1">
                <p className="text-xs font-semibold text-[#0b1c30]">
                  {allowDemoFallback ? "No notifications" : "No notifications."}
                </p>
                <p className="text-[11px] text-[#737686]">
                  {filter === "unread"
                    ? "You are all caught up!"
                    : "Updates on replies, grades, and moderation appear here."}
                </p>
              </div>
            ) : (
              visibleItems.map((item) => (
                <div
                  key={item.id}
                  onClick={() => handleMarkRead(item, true)}
                  className={`notification-bell__item_01 flex items-start gap-3 p-3.5 transition-colors cursor-pointer ${
                    item.isRead
                      ? "bg-white hover:bg-[#f8f9ff]"
                      : "bg-[#eff4ff]/50 hover:bg-[#eff4ff]"
                  }`}
                >
                  <span
                    className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${
                      item.isRead ? "bg-slate-300" : "bg-[#2563eb]"
                    }`}
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-[#0b1c30] leading-snug">
                        {item.title}
                      </p>
                      <span className="text-[10px] text-[#737686] whitespace-nowrap">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#434655] leading-relaxed line-clamp-2">
                      {item.message}
                    </p>
                  </div>

                  <div className="flex flex-col gap-1 shrink-0">
                    {!item.isRead && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMarkRead(item, false);
                        }}
                        className="p-1 rounded text-[#2563eb] hover:bg-white cursor-pointer"
                        title="Mark as read"
                        aria-label="Mark as read"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => handleDelete(item, e)}
                      className="p-1 rounded text-[#737686] hover:text-[#ba1a1a] hover:bg-white cursor-pointer"
                      title="Delete notification"
                      aria-label="Delete notification"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
