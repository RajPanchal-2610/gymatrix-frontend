import { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { LayoutGrid, Building2, Check, PlusCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useVisibleNavItems } from "@/hooks/useNavigationItems";
import { useGym } from "@/hooks/useGym";
import { usePermissions } from "@/contexts/PermissionsContext";
import { CreateGymDialog } from "@/components/gym/CreateGymDialog";
import { toast } from "sonner";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";

const GYM_PRIMARY_TITLES = [
  "Dashboard",
  "Members",
  "Payments",
  "Membership Plans",
  "Diet & Workout",
  "Inquiries",
  "Reports",
  "Staff & Trainers",
  "Settings",
];

const EXCLUDED_FROM_BOTTOM_BAR = new Set([
  "Notifications",
  "Attendance",
  "My Attendance & Payroll",
]);

const ADMIN_PRIMARY_TITLES = [
  "Dashboard",
  "Features",
  "Coupons",
  "Reports",
];

export function MobileBottomNav() {
  const [moreOpen, setMoreOpen] = useState(false);
  const [createGymOpen, setCreateGymOpen] = useState(false);
  const location = useLocation();
  const { isAdmin, visibleMainItems, visibleBottomItems } = useVisibleNavItems();
  const { gyms, gymId, switchGym, refreshGyms } = useGym();
  const { role } = usePermissions();

  const allVisible = [...visibleMainItems, ...visibleBottomItems];
  const priorityList = isAdmin ? ADMIN_PRIMARY_TITLES : GYM_PRIMARY_TITLES;

  // Pick up to 4 primary tabs in priority order, then fill if needed
  const primaryTabs = priorityList
    .map((title) => allVisible.find((item) => item.title === title))
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .slice(0, 4);

  if (primaryTabs.length < 4) {
    for (const item of allVisible) {
      if (primaryTabs.length >= 4) break;
      if (
        !EXCLUDED_FROM_BOTTOM_BAR.has(item.title) &&
        !primaryTabs.some((p) => p.resolvedUrl === item.resolvedUrl)
      ) {
        primaryTabs.push(item);
      }
    }
  }

  const primaryUrls = new Set(primaryTabs.map((t) => t.resolvedUrl));
  const moreItems = allVisible.filter((item) => !primaryUrls.has(item.resolvedUrl));
  const isMoreActive = moreItems.some((item) => location.pathname === item.resolvedUrl);

  const getShortLabel = (title: string) => {
    if (title === "Dashboard") return "Home";
    if (title === "My Attendance & Payroll") return "Attendance";
    if (title === "Membership Plans") return "Plans";
    if (title === "Staff & Trainers") return "Staff";
    return title;
  };

  return (
    <>
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border bg-card/95 backdrop-blur-xl safe-bottom"
      >
        <div className="grid grid-cols-5 h-16 px-1 items-center">
          {primaryTabs.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.resolvedUrl === "/" || item.resolvedUrl === "/admin/dashboard"
                ? location.pathname === item.resolvedUrl
                : location.pathname.startsWith(item.resolvedUrl);

            return (
              <NavLink
                key={item.resolvedUrl}
                to={item.resolvedUrl}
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
                  {getShortLabel(item.title)}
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
                isMoreActive || moreOpen ? "bg-primary/15 text-primary" : "bg-transparent"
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
            <DrawerTitle className="text-base font-semibold">Menu</DrawerTitle>
          </DrawerHeader>

          <div className="px-4 pb-6 overflow-y-auto space-y-5">
            {!isAdmin && (gyms.length > 1 || role?.isOwner) && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-1">
                  {gyms.length > 1 ? "Switch Gym" : "My Gym"}
                </p>
                <div className="chip-scroll pb-1">
                  {gyms.map((gym) => {
                    const active = gym.id === gymId;
                    const isInactive = gym.is_active === false;
                    return (
                      <button
                        key={gym.id}
                        type="button"
                        onClick={() => {
                          if (isInactive) {
                            toast.error("This gym is inactive due to subscription limits. Upgrade your plan to switch to it.");
                            return;
                          }
                          switchGym(gym.id);
                          setMoreOpen(false);
                        }}
                        className={cn(
                          "snap-start shrink-0 flex items-center gap-2 px-3.5 py-2 rounded-full border text-xs font-medium app-press",
                          isInactive && "opacity-60",
                          active
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-secondary/60 text-foreground border-border"
                        )}
                      >
                        <Building2 className="h-3.5 w-3.5" />
                        <span>{gym.name}</span>
                        {active && <Check className="h-3.5 w-3.5" />}
                      </button>
                    );
                  })}
                  {role?.isOwner && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreOpen(false);
                        setCreateGymOpen(true);
                      }}
                      className="snap-start shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-dashed border-primary/50 bg-primary/5 text-primary text-xs font-semibold app-press"
                    >
                      <PlusCircle className="h-3.5 w-3.5" />
                      <span>Create New Gym</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2.5">
              {moreItems.map((item) => {
                const Icon = item.icon;
                const isActive = location.pathname === item.resolvedUrl;
                return (
                  <NavLink
                    key={item.resolvedUrl}
                    to={item.resolvedUrl}
                    onClick={() => setMoreOpen(false)}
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
                        isActive ? "bg-primary text-primary-foreground" : "bg-card border border-border/60"
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="text-xs leading-tight line-clamp-2">
                      {item.title}
                    </span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        </DrawerContent>
      </Drawer>

      <CreateGymDialog
        open={createGymOpen}
        onOpenChange={setCreateGymOpen}
        onSuccess={refreshGyms}
      />
    </>
  );
}
