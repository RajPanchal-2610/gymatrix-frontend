import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Bell, Sun, Moon, Menu, ChevronLeft, LogOut, User as UserIcon, Dumbbell, Shield, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { GlobalSearch } from "./GlobalSearch";
import { InstallAppDialog } from "@/components/pwa/InstallAppDialog";
import { usePWAInstall } from "@/hooks/usePWAInstall";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useTheme } from "@/hooks/useTheme";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { useGym } from "@/hooks/useGym";
import { useNotifications } from "@/hooks/useNotifications";
import { usePermissions } from "@/contexts/PermissionsContext";
import { resolveNotificationRoute } from "@/utils/notificationNavigation";
import { formatDistanceToNow } from "date-fns";
import { ShieldAlert, CircleAlert, UserPlus, IndianRupee, CheckCheck } from "lucide-react";

interface TopBarProps {
  onMenuClick?: () => void;
  title?: string;
  hideMenuButton?: boolean;
}

export function TopBar({ onMenuClick, title = "Dashboard", hideMenuButton }: TopBarProps) {
  const { theme, toggleTheme } = useTheme();
  const { hasNativePrompt, promptInstall } = usePWAInstall();
  const navigate = useNavigate();
  const location = useLocation();
  const segments = location.pathname.split("/").filter(Boolean);
  const isAdminRoute = location.pathname.startsWith("/admin");
  const showMobileBack = isAdminRoute ? segments.length > 2 : segments.length > 1;
  const [userProfile, setUserProfile] = useState<{ full_name: string; email: string } | null>(null);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showInstallDialog, setShowInstallDialog] = useState(false);

  const { gyms, gymId } = useGym();
  const currentGym = gyms.find((g) => g.id === gymId);
  const { hasPermission, role, refreshPermissions } = usePermissions();
  const canViewFinance = hasPermission('view_payments');

  const {
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead
  } = useNotifications(gymId, canViewFinance);

  useEffect(() => {
    const getUserProfile = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('full_name')
          .eq('user_id', user.id)
          .maybeSingle();

        setUserProfile({
          full_name: profile?.full_name || user.email?.split('@')[0] || "User",
          email: user.email || ""
        });
      }
    };

    getUserProfile();

    window.addEventListener("profile-updated", getUserProfile);
    return () => {
      window.removeEventListener("profile-updated", getUserProfile);
    };
  }, []);

  const handleLogout = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        toast.error(error.message);
      } else {
        toast.success("Logged out successfully");
        const isAdmin = window.location.pathname.startsWith("/admin");
        navigate(isAdmin ? "/admin/login" : "/auth");
      }
    } catch (error) {
      console.error("Logout error", error);
      toast.error("Failed to log out");
    }
  };

  const handleSwitchToStaff = async () => {
    localStorage.setItem('activeRole', 'staff');
    toast.success(`Switched to ${role?.staffRoleName || 'Staff'} view`);
    await refreshPermissions();
    navigate('/');
  };

  const handleSwitchToOwner = async () => {
    localStorage.setItem('activeRole', 'owner');
    toast.success("Switched to Owner view");
    await refreshPermissions();
    navigate('/');
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'new_member':
        return <UserPlus className="h-4 w-4 text-blue-500" />;
      case 'payment_received':
      case 'payment':
        return <IndianRupee className="h-4 w-4 text-emerald-500" />;
      case 'membership_expiring':
      case 'overdue_payment':
        return <CircleAlert className="h-4 w-4 text-amber-500" />;
      case 'system':
      default:
        return <ShieldAlert className="h-4 w-4 text-purple-500" />;
    }
  };

  const handleNotificationClick = async (notif: any) => {
    if (!notif.is_read) {
      await markAsRead(notif.id);
    }

    const route = await resolveNotificationRoute(notif);
    navigate(route || '/notifications');
  };

  return (
    <header className="min-h-14 lg:h-16 safe-top border-b border-border bg-card/80 backdrop-blur-xl sticky top-0 z-30 flex items-center justify-between px-3 sm:px-4 lg:px-6">
      <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
        {showMobileBack ? (
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden shrink-0 touch-target app-press -ml-1"
            onClick={() => navigate(-1)}
            aria-label="Go back"
          >
            <ChevronLeft className="h-5 w-5" />
          </Button>
        ) : (
          <>
            <div className="lg:hidden h-8 w-8 rounded-lg bg-white p-0.5 border border-border flex items-center justify-center shrink-0 overflow-hidden">
              {!isAdminRoute && currentGym?.logo_url ? (
                <img
                  src={currentGym.logo_url}
                  alt={currentGym.name}
                  className="h-full w-full object-cover rounded-[6px]"
                />
              ) : (
                <img
                  src="/logo.png"
                  alt="Gymatrix Logo"
                  className="h-full w-full object-contain"
                />
              )}
            </div>
            {!hideMenuButton && (
              <Button
                variant="ghost"
                size="icon"
                className="hidden shrink-0"
                onClick={onMenuClick}
              >
                <Menu className="h-5 w-5" />
              </Button>
            )}
          </>
        )}
        <div className="min-w-0">
          <p className="lg:hidden text-[11px] font-semibold text-primary truncate leading-tight">
            {!isAdminRoute && currentGym?.name ? currentGym.name : "Gymatrix"}
          </p>
          <h1 className="text-sm sm:text-xl font-semibold text-foreground truncate leading-tight max-w-[160px] min-[390px]:max-w-[210px] sm:max-w-none" title={title}>
            {title}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        {/* Install Desktop App Button */}
        <Button
          variant="outline"
          size="sm"
          onClick={async () => {
            if (hasNativePrompt) {
              await promptInstall();
              return;
            }
            setShowInstallDialog(true);
          }}
          className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold h-9 border-primary/20 hover:bg-primary/10 hover:text-primary transition-colors"
          title="Install Gymatrix Desktop App"
        >
          <Download className="h-3.5 w-3.5 text-primary" />
          <span>Install App</span>
        </Button>

        {/* Search */}
        <GlobalSearch />

        {/* Theme Toggle */}
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          className="text-muted-foreground hover:text-foreground"
        >
          {theme === "dark" ? (
            <Sun className="h-5 w-5" />
          ) : (
            <Moon className="h-5 w-5" />
          )}
        </Button>

        {/* Notifications */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="relative text-muted-foreground hover:text-foreground">
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <Badge className="absolute -top-1 -right-1 h-5 w-5 p-0 flex items-center justify-center text-[10px] bg-accent text-accent-foreground animate-pulse shadow-glow">
                  {unreadCount}
                </Badge>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80 p-0">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/20">
              <DropdownMenuLabel className="p-0 font-semibold text-sm">Notifications</DropdownMenuLabel>
              {unreadCount > 0 && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    markAllAsRead();
                  }}
                  className="text-xs text-primary hover:text-primary/80 font-medium flex items-center gap-1 transition-colors"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark all as read
                </button>
              )}
            </div>
            
            <div className="max-h-[300px] overflow-y-auto">
              {notifications.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  No notifications yet
                </div>
              ) : (
                notifications.slice(0, 5).map((notif) => (
                  <DropdownMenuItem
                    key={notif.id}
                    onClick={() => handleNotificationClick(notif)}
                    className={`flex items-start gap-3 px-4 py-3 cursor-pointer border-b border-border/50 last:border-0 hover:bg-muted/50 transition-colors ${
                      !notif.is_read ? 'bg-primary/5 font-medium' : ''
                    }`}
                  >
                    <div className="mt-0.5 p-1 rounded-md bg-secondary flex-shrink-0">
                      {getNotificationIcon(notif.type)}
                    </div>
                    <div className="flex flex-col gap-1 min-w-0 flex-1">
                      <span className="text-sm text-foreground truncate">{notif.title}</span>
                      <span className="text-xs text-muted-foreground line-clamp-2 font-normal leading-relaxed">{notif.message}</span>
                      <span className="text-[10px] text-muted-foreground/80 font-normal">
                        {formatDistanceToNow(new Date(notif.created_at), { addSuffix: true })}
                      </span>
                    </div>
                    {!notif.is_read && (
                      <span className="h-2 w-2 rounded-full bg-primary mt-1.5 flex-shrink-0" />
                    )}
                  </DropdownMenuItem>
                ))
              )}
            </div>
            
            <div className="border-t border-border bg-muted/10">
              <button
                onClick={() => navigate('/notifications')}
                className="w-full text-center py-2.5 text-xs text-primary hover:text-primary/80 font-medium transition-colors hover:bg-muted/30"
              >
                View all notifications
              </button>
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* User Menu Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="relative h-9 w-9 rounded-full border border-primary/20 p-0 flex items-center justify-center">
              <Avatar className="h-8 w-8">
                <AvatarFallback className="bg-primary/10 text-primary font-bold text-xs">
                  {userProfile?.full_name ? userProfile.full_name.substring(0, 2).toUpperCase() : "U"}
                </AvatarFallback>
              </Avatar>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56" forceMount>
            <DropdownMenuLabel className="font-normal">
              <div className="flex flex-col space-y-1">
                <p className="text-sm font-semibold leading-none text-foreground">{userProfile?.full_name || "User"}</p>
                <p className="text-xs leading-none text-muted-foreground truncate">{userProfile?.email || "user@example.com"}</p>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => navigate("/profile")} className="cursor-pointer">
              <UserIcon className="mr-2 h-4 w-4" />
              <span>My Profile</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setShowInstallDialog(true)} className="cursor-pointer">
              <Download className="mr-2 h-4 w-4 text-primary" />
              <span>Install Desktop App</span>
            </DropdownMenuItem>
            {role?.isOwner && role?.hasStaffRecord && (
              <>
                <DropdownMenuSeparator />
                {role.name === 'Owner' ? (
                  <DropdownMenuItem onClick={handleSwitchToStaff} className="cursor-pointer text-primary font-medium focus:text-primary">
                    <Dumbbell className="mr-2 h-4 w-4" />
                    <span>Switch to {role.staffRoleName || 'Staff'} View</span>
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onClick={handleSwitchToOwner} className="cursor-pointer text-primary font-medium focus:text-primary">
                    <Shield className="mr-2 h-4 w-4" />
                    <span>Switch to Owner View</span>
                  </DropdownMenuItem>
                )}
              </>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => setShowLogoutConfirm(true)} className="cursor-pointer text-destructive focus:text-destructive">
              <LogOut className="mr-2 h-4 w-4" />
              <span>Log out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <AlertDialog open={showLogoutConfirm} onOpenChange={setShowLogoutConfirm}>
        <AlertDialogContent className="max-w-[380px] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure you want to log out?</AlertDialogTitle>
            <AlertDialogDescription>
              You will need to sign back in to access your account.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="grid grid-cols-2 gap-2.5 sm:flex sm:justify-end">
            <AlertDialogCancel className="mt-0">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleLogout} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Log Out
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <InstallAppDialog
        open={showInstallDialog}
        onOpenChange={setShowInstallDialog}
        showBanner={false}
      />
    </header>
  );
}
