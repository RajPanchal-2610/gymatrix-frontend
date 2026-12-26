import { useState, useEffect } from "react";
import { AppSidebar } from "./AppSidebar";
import { TopBar } from "./TopBar";
import { MobileBottomNav } from "./MobileBottomNav";
import { cn } from "@/lib/utils";
import { Outlet, useLocation, Navigate } from "react-router-dom";
import { useGym } from "@/hooks/useGym";
import { useSubscription } from "@/hooks/useSubscription";
import { usePermissions } from "@/contexts/PermissionsContext";
import { ConflictResolutionDialog } from "../gym/ConflictResolutionDialog";
import { AlertTriangle } from "lucide-react";

interface DashboardLayoutProps {
  children?: React.ReactNode;
  title?: string;
  hideSidebar?: boolean;
}

export function DashboardLayout({ children, title, hideSidebar = false }: DashboardLayoutProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const { isGymInactive } = useGym();
  const { isSubscriptionActive, loading: subscriptionLoading } = useSubscription();
  const { role, loading: permissionsLoading } = usePermissions();

  const isAdmin = location.pathname.startsWith("/admin");
  const isOwner = role?.isOwner || role?.name?.toLowerCase() === "owner";
  const isPlanExpired = !isAdmin && !subscriptionLoading && !isSubscriptionActive;
  const effectiveHideSidebar = hideSidebar || isPlanExpired;

  // Close mobile sidebar on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  if (isPlanExpired && !permissionsLoading && isOwner && location.pathname !== "/pricing") {
    return <Navigate to="/pricing" replace />;
  }

  // Function to get title from current path if not provided
  const getPageTitle = () => {
    if (title) return title;

    const segments = location.pathname.split('/').filter(Boolean);
    if (segments.length === 0) return 'Dashboard';

    const lastSegment = segments[segments.length - 1];

    // Check if the last segment is a numeric ID or a UUID
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const isId = !isNaN(Number(lastSegment)) || uuidRegex.test(lastSegment);

    if (isId && segments.length > 1) {
      const parentSegment = segments[segments.length - 2];
      const cleanParent = parentSegment.replace(/[-_]/g, ' ');
      const formattedParent = cleanParent
        .split(' ')
        .map(w => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');

      if (formattedParent.endsWith('s')) {
        return formattedParent.slice(0, -1) + ' Detail';
      }
      return formattedParent + ' Detail';
    }

    const cleanSegment = lastSegment.replace(/[-_]/g, ' ');
    return cleanSegment
      .split(' ')
      .map(w => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Mobile Overlay */}
      {mobileOpen && !effectiveHideSidebar && (
        <div
          className="fixed inset-0 bg-background/80 backdrop-blur-sm z-30 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar - Hidden on mobile by default */}
      {!effectiveHideSidebar && (
        <div className={cn(
          "lg:block",
          mobileOpen ? "block" : "hidden"
        )}>
          <AppSidebar
            collapsed={sidebarCollapsed}
            onCollapsedChange={setSidebarCollapsed}
          />
        </div>
      )}

      {/* Main Content */}
      <div
        className={cn(
          "transition-all duration-300",
          effectiveHideSidebar ? "" : (sidebarCollapsed ? "lg:ml-16" : "lg:ml-64")
        )}
      >
        <TopBar
          title={getPageTitle()}
          onMenuClick={() => setMobileOpen(!mobileOpen)}
          hideMenuButton={effectiveHideSidebar}
        />
        {isGymInactive && (
          <div className="bg-amber-500/10 border-b border-amber-500/20 px-6 py-2.5 flex items-center gap-2 text-amber-600 dark:text-amber-500 font-bold text-xs">
            <AlertTriangle className="h-4 w-4 shrink-0 animate-pulse text-amber-500" />
            <span>This gym is inactive due to subscription limits. Please select an active gym or upgrade.</span>
          </div>
        )}
        <main className={cn(
          "p-4 lg:p-6 animate-fade-in overflow-x-hidden",
          !effectiveHideSidebar && "pb-24 lg:pb-6"
        )}>
          {children || <Outlet />}
        </main>
        <ConflictResolutionDialog />
      </div>

      {/* Mobile App Bottom Navigation */}
      {!effectiveHideSidebar && <MobileBottomNav />}
    </div>
  );
}
