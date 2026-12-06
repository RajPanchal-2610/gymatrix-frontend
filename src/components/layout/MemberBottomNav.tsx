import { useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  QrCode,
  Dumbbell,
  Apple,
  CalendarCheck,
  IndianRupee,
  User,
  LayoutGrid,
  LogOut,
  RefreshCw,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";

interface MemberBottomNavProps {
  memberName?: string;
  memberImage?: string;
  planName?: string;
  daysLeft?: number;
  refreshing?: boolean;
  onRefresh?: () => void;
  onLogout?: () => void;
  onScanQr?: () => void;
}

const leftTabs = [
  { path: "/member/dashboard", label: "Home", icon: LayoutDashboard },
];

const rightTabs = [
  { path: "/member/workouts", label: "Workouts", icon: Dumbbell },
  { path: "/member/payments", label: "Payments", icon: IndianRupee },
];

const moreMenuItems = [
  { path: "/member/diet", title: "Diet & Nutrition", icon: Apple },
  { path: "/member/attendance", title: "Attendance", icon: CalendarCheck },
  { path: "/member/profile", title: "My Profile", icon: User },
];

export function MemberBottomNav({
  memberName,
  memberImage,
  planName,
  daysLeft,
  refreshing,
  onRefresh,
  onLogout,
  onScanQr,
}: MemberBottomNavProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const isMoreActive = moreMenuItems.some((item) =>
    location.pathname.startsWith(item.path)
  );

  return (
    <>
      <nav
        aria-label="Member mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border bg-card/95 backdrop-blur-xl safe-bottom"
      >
        <div className="grid grid-cols-5 h-16 px-1 items-center">
          {leftTabs.map((item) => {
            const Icon = item.icon;
            const isActive =
              location.pathname === "/member/dashboard" ||
              location.pathname === "/member";

            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 py-1.5 touch-target app-press transition-colors",
                  isActive
                    ? "text-primary font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <div
                  className={cn(
                    "flex items-center justify-center w-12 h-7 rounded-full transition-colors duration-200",
                    isActive ? "bg-primary/15 text-primary" : "bg-transparent"
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </div>
                <span className="text-[11px] leading-none truncate max-w-[64px]">
                  {item.label}
                </span>
              </NavLink>
            );
          })}

          {/* Scan QR Action */}
          <button
            type="button"
            onClick={() => (onScanQr ? onScanQr() : navigate("/member/attendance"))}
            className="flex flex-col items-center justify-center gap-1 py-1.5 touch-target app-press text-muted-foreground hover:text-foreground transition-colors"
          >
            <div className="flex items-center justify-center w-12 h-7 rounded-full bg-transparent transition-colors duration-200">
              <QrCode className="h-[18px] w-[18px]" />
            </div>
            <span className="text-[11px] leading-none truncate max-w-[64px]">
              Scan QR
            </span>
          </button>

          {rightTabs.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname.startsWith(item.path);

            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 py-1.5 touch-target app-press transition-colors",
                  isActive
                    ? "text-primary font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <div
                  className={cn(
                    "flex items-center justify-center w-12 h-7 rounded-full transition-colors duration-200",
                    isActive ? "bg-primary/15 text-primary" : "bg-transparent"
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </div>
                <span className="text-[11px] leading-none truncate max-w-[64px]">
                  {item.label}
                </span>
              </NavLink>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={cn(
              "flex flex-col items-center justify-center gap-1 py-1.5 touch-target app-press transition-colors",
              isMoreActive || moreOpen
                ? "text-primary font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <div
              className={cn(
                "flex items-center justify-center w-12 h-7 rounded-full transition-colors duration-200",
                isMoreActive || moreOpen
                  ? "bg-primary/15 text-primary"
                  : "bg-transparent"
              )}
            >
              <LayoutGrid className="h-[18px] w-[18px]" />
            </div>
            <span className="text-[11px] leading-none">More</span>
          </button>
        </div>
      </nav>

      <Drawer open={moreOpen} onOpenChange={setMoreOpen}>
        <DrawerContent className="max-h-[85vh] safe-bottom">
          <DrawerHeader className="pb-2 text-left">
            <DrawerTitle className="text-base font-semibold">Member Menu</DrawerTitle>
          </DrawerHeader>

          <div className="px-4 pb-6 overflow-y-auto space-y-5">
            {/* Member Info Strip */}
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                navigate("/member/profile");
              }}
              className="w-full text-left flex items-center justify-between gap-3 p-3 rounded-2xl bg-secondary/50 border border-border/60 app-press hover:bg-secondary/80 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Avatar className="h-11 w-11 border border-border shrink-0">
                  <AvatarImage src={memberImage} />
                  <AvatarFallback className="bg-primary/10 text-primary font-bold text-xs uppercase">
                    {memberName ? memberName.substring(0, 2) : "M"}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">
                    {memberName || "Member"}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {planName || "Standard Membership"}
                  </p>
                </div>
              </div>
              {typeof daysLeft === "number" && (
                <Badge
                  variant={daysLeft <= 7 ? "destructive" : "secondary"}
                  className="shrink-0 text-[11px]"
                >
                  {daysLeft}d left
                </Badge>
              )}
            </button>

            {/* Menu Grid */}
            <div className="grid grid-cols-3 gap-2.5">
              {moreMenuItems.map((item) => {
                const Icon = item.icon;
                const isActive = location.pathname.startsWith(item.path);
                return (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      navigate(item.path);
                    }}
                    className={cn(
                      "flex flex-col items-center justify-center gap-2 p-3 rounded-2xl border text-center min-h-[84px] app-press transition-colors",
                      isActive
                        ? "bg-primary/10 border-primary/40 text-primary font-semibold"
                        : "bg-secondary/40 border-border/60 text-foreground hover:bg-secondary/70"
                    )}
                  >
                    <div
                      className={cn(
                        "h-10 w-10 rounded-xl flex items-center justify-center",
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : "bg-card border border-border/60"
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="text-xs leading-tight line-clamp-2">
                      {item.title}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Quick Actions */}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              {onRefresh && (
                <button
                  type="button"
                  onClick={() => {
                    onRefresh();
                    setMoreOpen(false);
                  }}
                  className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-border bg-card text-xs font-medium app-press"
                >
                  <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
                  <span>Refresh Data</span>
                </button>
              )}
              {onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onLogout();
                  }}
                  className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-destructive/30 bg-destructive/10 text-destructive text-xs font-medium app-press"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Logout</span>
                </button>
              )}
            </div>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
