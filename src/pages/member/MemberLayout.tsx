import { useState, useEffect } from "react";
import { Outlet, useNavigate, useLocation, useOutletContext, Link } from "react-router-dom";
import {
  LayoutDashboard,
  QrCode,
  CalendarCheck,
  Dumbbell,
  Apple,
  IndianRupee,
  Lock,
  Menu,
  Sun,
  Moon,
  LogOut,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Phone,
  Loader2,
  User,
  Download,
  ChevronsUpDown,
  Check,
  Building2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { memberAuthService, MemberSessionData, MemberGymOption } from "@/services/memberAuthService";
import { MemberBottomNav } from "@/components/layout/MemberBottomNav";
import { MemberQrScannerModal } from "@/components/attendance/MemberQrScannerModal";
import { InstallAppDialog } from "@/components/pwa/InstallAppDialog";
import { usePWAInstall } from "@/hooks/usePWAInstall";
import { useTheme } from "@/hooks/useTheme";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export interface MemberPortalContextType {
  member: MemberSessionData | null;
  dashboardData: any;
  loading: boolean;
  refreshing: boolean;
  handleRefresh: () => void;
  daysLeft: number;
  isExpiringSoon: boolean;
}

export function useMemberPortal() {
  return useOutletContext<MemberPortalContextType>();
}

interface NavItem {
  path: string;
  title: string;
  icon: any;
  badge?: string;
}

const navItems: NavItem[] = [
  { path: "/member/dashboard", title: "Dashboard", icon: LayoutDashboard },
  { path: "/member/attendance", title: "Attendance History", icon: CalendarCheck },
  { path: "/member/workouts", title: "Workout Routine", icon: Dumbbell },
  { path: "/member/diet", title: "Diet & Nutrition", icon: Apple },
  { path: "/member/payments", title: "Payments & Invoices", icon: IndianRupee },
  { path: "/member/profile", title: "My Profile", icon: User },
];

export default function MemberLayout() {
  const [member, setMember] = useState<MemberSessionData | null>(null);
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Layout states
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [showInstallDialog, setShowInstallDialog] = useState(false);
  const [switchingGym, setSwitchingGym] = useState(false);
  const { isInstalled, hasNativePrompt, promptInstall } = usePWAInstall();

  const handleInstallApp = async () => {
    if (hasNativePrompt) {
      await promptInstall();
      return;
    }
    setShowInstallDialog(true);
  };

  // Theme support
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const loadData = async () => {
    try {
      const data = await memberAuthService.getDashboardData();
      setDashboardData(data);
      if (data.member) {
        setMember({
          id: data.member.id,
          full_name: data.member.full_name,
          phone: data.member.phone,
          email: data.member.email,
          image_url: data.member.image_url,
          gym_id: data.member.gym_id,
          gym_name: data.member.gyms?.name || "Gymatrix Partner Gym",
          gym_logo: data.member.gyms?.logo_url,
          gym_phone: data.member.gyms?.phone,
          gym_address: data.member.gyms?.address,
          status: data.member.status,
          expiry_date: data.member.expiry_date,
          plan_name: data.member.gym_membership_plans?.name || "Standard Membership",
          upi_settings: data.member.gyms?.notification_settings?.upi_settings,
        });
      }
    } catch (err: any) {
      console.error("Error loading member dashboard data:", err);
      const isGymBlocked =
        err.code === "GYM_SUBSCRIPTION_INACTIVE" ||
        err.code === "GYM_INACTIVE" ||
        err.code === "GYM_NOT_FOUND";
      if (isGymBlocked || (err.message && err.message.includes("Session expired"))) {
        if (isGymBlocked) {
          toast.error(err.message);
        }
        memberAuthService.logout();
        navigate("/member/login");
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!memberAuthService.isLoggedIn()) {
      navigate("/member/login", { replace: true });
      return;
    }
    setMember(memberAuthService.getStoredMember());
    loadData();

    const handleAuthChange = () => {
      if (!memberAuthService.isLoggedIn()) {
        navigate("/member/login", { replace: true });
      }
    };

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === "gymatrix_member_token" || e.key === null) {
        handleAuthChange();
      }
    };

    window.addEventListener("member-auth-changed", handleAuthChange);
    window.addEventListener("storage", handleStorageChange);

    return () => {
      window.removeEventListener("member-auth-changed", handleAuthChange);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [navigate]);

  // Close mobile sidebar on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const handleLogout = () => {
    memberAuthService.logout();
    toast.info("Logged out successfully");
    navigate("/member/login");
  };

  const handleRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const availableGyms: MemberGymOption[] = dashboardData?.availableGyms || [];

  const handleSwitchGym = async (targetGymId: number) => {
    if (switchingGym || targetGymId === member?.gym_id) return;
    try {
      setSwitchingGym(true);
      const res = await memberAuthService.switchGym(targetGymId);
      setMember(res.member);
      await loadData();
      toast.success(`Switched to ${res.member.gym_name}`);
    } catch (err: any) {
      toast.error(err.message || "Failed to switch gym");
    } finally {
      setSwitchingGym(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center space-y-4">
        <Loader2 className="h-10 w-10 text-primary animate-spin" />
        <p className="text-sm text-muted-foreground animate-pulse font-medium">
          Loading Member Portal...
        </p>
      </div>
    );
  }

  const memberInfo = dashboardData?.member;
  const daysLeft = memberInfo?.expiry_date
    ? Math.max(
        0,
        Math.ceil(
          (new Date(memberInfo.expiry_date).getTime() - new Date().getTime()) /
            (1000 * 60 * 60 * 24)
        )
      )
    : 0;

  const isExpiringSoon = daysLeft > 0 && daysLeft <= 7;

  // Active page title
  const currentNav = navItems.find((n) => location.pathname.startsWith(n.path));
  const activeTitle = currentNav ? currentNav.title : "Member Portal";
  const memberSegments = location.pathname.split("/").filter(Boolean);
  const showMobileBack = memberSegments.length > 2;

  return (
    <div className="min-h-screen bg-background text-foreground flex">
      {/* Sidebar - Desktop only (mobile uses MemberBottomNav) */}
      <aside
        className={cn(
          "hidden lg:flex fixed left-0 top-0 bottom-0 z-40 bg-card border-r border-border flex-col transition-all duration-300",
          sidebarCollapsed ? "w-16" : "w-64"
        )}
      >
        {/* Brand / Gym Header */}
        <div className="h-16 flex items-center justify-between px-3 border-b border-border">
          {availableGyms.length > 1 ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  disabled={switchingGym}
                  className={cn(
                    "flex items-center gap-3 overflow-hidden transition-all duration-200 cursor-pointer rounded-lg hover:bg-muted/60 p-1 -ml-1 text-left",
                    sidebarCollapsed ? "justify-center w-full" : "flex-1 min-w-0"
                  )}
                >
                  <div className="h-10 w-10 rounded-lg bg-white p-1 border border-border flex items-center justify-center flex-shrink-0 shadow-sm overflow-hidden">
                    <img
                      src={member?.gym_logo || "/logo.png"}
                      alt="Gymatrix Logo"
                      className="h-full w-full object-contain"
                    />
                  </div>
                  {!sidebarCollapsed && (
                    <>
                      <div className="flex flex-col min-w-0 flex-1">
                        <span className="font-bold text-sm leading-tight truncate text-foreground">
                          {member?.gym_name || "GYMATRIX"}
                        </span>
                        <span className="text-[11px] font-semibold text-primary uppercase tracking-wider">
                          Member Portal
                        </span>
                      </div>
                      <ChevronsUpDown className="h-4 w-4 text-muted-foreground shrink-0" />
                    </>
                  )}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56" align="start" side={sidebarCollapsed ? "right" : "bottom"}>
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                  Switch Gym
                </DropdownMenuLabel>
                {availableGyms.map((g) => (
                  <DropdownMenuItem
                    key={g.gym_id}
                    onClick={() => handleSwitchGym(g.gym_id)}
                    className="cursor-pointer flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Building2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span className="truncate text-sm font-medium">{g.gym_name}</span>
                    </div>
                    {g.gym_id === member?.gym_id && (
                      <Check className="h-4 w-4 text-primary shrink-0" />
                    )}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Link
              to="/member/dashboard"
              className={cn(
                "flex items-center gap-3 overflow-hidden transition-all duration-200 cursor-pointer",
                sidebarCollapsed ? "justify-center w-full" : "flex-1"
              )}
            >
              <div className="h-10 w-10 rounded-lg bg-white p-1 border border-border flex items-center justify-center flex-shrink-0 shadow-sm overflow-hidden">
                <img
                  src={member?.gym_logo || "/logo.png"}
                  alt="Gymatrix Logo"
                  className="h-full w-full object-contain"
                />
              </div>
              {!sidebarCollapsed && (
                <div className="flex flex-col min-w-0">
                  <span className="font-bold text-sm leading-tight truncate text-foreground">
                    {member?.gym_name || "GYMATRIX"}
                  </span>
                  <span className="text-[11px] font-semibold text-primary uppercase tracking-wider">
                    Member Portal
                  </span>
                </div>
              )}
            </Link>
          )}

          {/* Desktop Collapse Toggle */}
          {!sidebarCollapsed && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="h-7 w-7 text-muted-foreground hover:bg-muted hidden lg:flex"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
          )}
        </div>

        {/* Collapsed expand button */}
        {sidebarCollapsed && (
          <div className="hidden lg:flex justify-center py-2 border-b border-border">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarCollapsed(false)}
              className="h-7 w-7 text-muted-foreground hover:bg-muted"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}

        {/* Navigation Items */}
        <div className="flex-1 overflow-y-auto py-3 px-2 space-y-1">
          <TooltipProvider delayDuration={0}>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.path === "/member/dashboard"
                  ? location.pathname === "/member/dashboard" || location.pathname === "/member"
                  : location.pathname.startsWith(item.path);

              const buttonContent = (
                <Link
                  key={item.path}
                  to={item.path}
                  className={cn(
                    "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group relative",
                    isActive
                      ? "bg-primary text-primary-foreground shadow-glow font-semibold"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4 flex-shrink-0 transition-transform duration-200 group-hover:scale-110",
                      isActive
                        ? "text-primary-foreground"
                        : "text-muted-foreground group-hover:text-primary"
                    )}
                  />
                  {!sidebarCollapsed && (
                    <span className="truncate flex-1 text-left">{item.title}</span>
                  )}
                  {!sidebarCollapsed && item.badge && (
                    <span className="ml-auto text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-full bg-primary/20 text-primary border border-primary/30">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );

              if (sidebarCollapsed) {
                return (
                  <Tooltip key={item.path}>
                    <TooltipTrigger asChild>{buttonContent}</TooltipTrigger>
                    <TooltipContent side="right" className="font-medium">
                      {item.title}
                    </TooltipContent>
                  </Tooltip>
                );
              }

              return buttonContent;
            })}
          </TooltipProvider>
        </div>

        {/* Bottom User Profile Section (matching Owner/Staff AppSidebar) */}
        <div className="px-3 py-4 border-t border-border">
          <div
            className={cn(
              "flex items-center gap-3 p-2 rounded-lg relative group",
              sidebarCollapsed ? "justify-center" : "bg-muted/40"
            )}
          >
            <Link
              to="/member/profile"
              className={cn(
                "flex flex-1 items-center gap-3 min-w-0 text-left hover:opacity-85 transition-opacity",
                sidebarCollapsed && "justify-center"
              )}
            >
              <Avatar className="h-9 w-9 border border-primary/20 flex-shrink-0">
                <AvatarImage src={memberInfo?.image_url} />
                <AvatarFallback className="bg-primary/10 text-primary font-bold text-xs uppercase">
                  {memberInfo?.full_name ? memberInfo.full_name.substring(0, 2) : "M"}
                </AvatarFallback>
              </Avatar>
              {!sidebarCollapsed && (
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-foreground truncate">
                    {memberInfo?.full_name || "Member"}
                  </p>
                  <p className="text-[10px] text-muted-foreground truncate opacity-70 italic font-medium">
                    {memberInfo?.email || memberInfo?.phone || ""}
                  </p>
                </div>
              )}
            </Link>

            {!sidebarCollapsed && (
              <TooltipProvider delayDuration={0}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors flex-shrink-0"
                      onClick={() => setShowLogoutConfirm(true)}
                      aria-label="Logout"
                    >
                      <LogOut className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top">Logout</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}

            {sidebarCollapsed && (
              <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity bg-background/80 backdrop-blur-sm flex items-center justify-center rounded-lg">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-destructive"
                  onClick={() => setShowLogoutConfirm(true)}
                  aria-label="Logout"
                >
                  <LogOut className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div
        className={cn(
          "flex-1 flex flex-col min-w-0 transition-all duration-300",
          sidebarCollapsed ? "lg:ml-16" : "lg:ml-64"
        )}
      >
        {/* Top Header Bar */}
        <header className="min-h-14 lg:h-16 safe-top border-b border-border bg-card/80 backdrop-blur-xl sticky top-0 z-30 px-3 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {showMobileBack ? (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => navigate(-1)}
                className="lg:hidden shrink-0 touch-target app-press -ml-1"
                aria-label="Go back"
              >
                <ChevronLeft className="h-5 w-5" />
              </Button>
            ) : (
              <div className="lg:hidden h-8 w-8 rounded-lg bg-white p-0.5 border border-border flex items-center justify-center shrink-0 overflow-hidden">
                <img
                  src={member?.gym_logo || "/logo.png"}
                  alt={member?.gym_name || "Gymatrix"}
                  className="h-full w-full object-contain"
                />
              </div>
            )}
            <div className="min-w-0">
              <p className="lg:hidden text-[11px] font-semibold text-primary truncate leading-tight">
                {member?.gym_name || "GYMATRIX"}
              </p>
              <h1 className="text-sm sm:text-lg font-bold leading-tight tracking-tight text-foreground truncate">
                {activeTitle}
              </h1>
              <p className="text-xs text-muted-foreground hidden sm:block">
                Welcome back, {memberInfo?.full_name || "Member"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            {availableGyms.length > 1 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={switchingGym}
                    className="lg:hidden h-9 text-xs gap-1 max-w-[130px] border-primary/20 app-press"
                  >
                    <Building2 className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="truncate">{member?.gym_name || "Gym"}</span>
                    <ChevronsUpDown className="h-3 w-3 text-muted-foreground shrink-0" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-56" align="end">
                  <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                    Switch Gym
                  </DropdownMenuLabel>
                  {availableGyms.map((g) => (
                    <DropdownMenuItem
                      key={g.gym_id}
                      onClick={() => handleSwitchGym(g.gym_id)}
                      className="cursor-pointer flex items-center justify-between gap-2"
                    >
                      <span className="truncate text-sm font-medium">{g.gym_name}</span>
                      {g.gym_id === member?.gym_id && (
                        <Check className="h-4 w-4 text-primary shrink-0" />
                      )}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            {!isInstalled && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleInstallApp}
                className="h-9 text-xs gap-1.5 border-primary/20 hover:bg-primary/10 hover:text-primary app-press"
                title="Install Gymatrix App"
              >
                <Download className="h-3.5 w-3.5 text-primary" />
                <span className="hidden sm:inline">Install App</span>
              </Button>
            )}

            {/* Refresh Data Button */}
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={refreshing}
              className="h-9 text-xs gap-1.5 app-press"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
              <span className="hidden sm:inline">Refresh</span>
            </Button>

            {/* Theme Toggle Button */}
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              className="h-9 w-9 text-muted-foreground app-press"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            {/* Member Profile Dropdown (matching Owner/Staff TopBar) */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  className="relative h-9 w-9 rounded-full border border-primary/20 p-0 flex items-center justify-center app-press"
                  aria-label="Member profile menu"
                >
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={memberInfo?.image_url} />
                    <AvatarFallback className="bg-primary/10 text-primary font-bold text-xs uppercase">
                      {memberInfo?.full_name ? memberInfo.full_name.substring(0, 2) : "M"}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56" forceMount>
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-semibold leading-none text-foreground">
                      {memberInfo?.full_name || "Member"}
                    </p>
                    <p className="text-xs leading-none text-muted-foreground font-mono truncate">
                      {memberInfo?.phone || memberInfo?.email || ""}
                    </p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate("/member/profile")} className="cursor-pointer">
                  <User className="mr-2 h-4 w-4" />
                  <span>My Profile</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setScannerOpen(true)} className="cursor-pointer">
                  <QrCode className="mr-2 h-4 w-4" />
                  <span>Scan Gym QR</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => setShowLogoutConfirm(true)}
                  className="cursor-pointer text-destructive focus:text-destructive"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>Log out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8 space-y-6 overflow-y-auto overflow-x-hidden">
          {/* Expiry Warning Banner */}
          {isExpiringSoon && (
            <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-500 flex items-center justify-between gap-3 animate-in fade-in">
              <div className="flex items-center gap-3">
                <AlertCircle className="h-5 w-5 flex-shrink-0" />
                <div className="text-xs sm:text-sm">
                  <span className="font-bold">Membership Expiring Soon!</span> You have{" "}
                  <strong className="underline">{daysLeft} days remaining</strong>. Please contact your front desk to renew.
                </div>
              </div>
              {member?.gym_phone && (
                <a
                  href={`tel:${member.gym_phone}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-black text-xs font-bold hover:bg-amber-400 transition-colors flex-shrink-0"
                >
                  <Phone className="h-3.5 w-3.5" /> Call Front Desk
                </a>
              )}
            </div>
          )}

          {/* Child Pages Outlet */}
          <Outlet
            context={{
              member,
              dashboardData,
              loading,
              refreshing,
              handleRefresh,
              daysLeft,
              isExpiringSoon,
            }}
          />
        </main>
      </div>

      {/* Mobile App Bottom Navigation */}
      <MemberBottomNav
        memberName={memberInfo?.full_name}
        memberImage={memberInfo?.image_url}
        planName={member?.plan_name}
        daysLeft={daysLeft}
        refreshing={refreshing}
        onRefresh={handleRefresh}
        onLogout={() => setShowLogoutConfirm(true)}
        onScanQr={() => setScannerOpen(true)}
      />

      {/* Global Member QR Scanner Modal */}
      <MemberQrScannerModal
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        gymName={member?.gym_name}
        onSuccess={handleRefresh}
      />

      {/* Logout Confirmation Dialog */}
      <Dialog open={showLogoutConfirm} onOpenChange={setShowLogoutConfirm}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-[380px] rounded-2xl">
          <DialogHeader>
            <DialogTitle>Log Out of Member Portal?</DialogTitle>
            <DialogDescription>
              Are you sure you want to log out? You will need your mobile number and password to log back in.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="grid grid-cols-2 gap-2.5 sm:flex sm:justify-end">
            <Button variant="outline" onClick={() => setShowLogoutConfirm(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleLogout}>
              Log Out
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <InstallAppDialog
        open={showInstallDialog}
        onOpenChange={setShowInstallDialog}
        showBanner={false}
      />
    </div>
  );
}
