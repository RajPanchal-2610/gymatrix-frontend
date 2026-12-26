import {
  LayoutDashboard,
  Users,
  CreditCard,
  CalendarCheck,
  UserCog,
  BarChart3,
  Settings,
  Package,
  Wallet,
  List,
  Mail,
  Shield,
  Apple,
  TicketPercent,
  Trophy,
  IndianRupee,
  Bell,
  LucideIcon,
} from "lucide-react";
import { useLocation } from "react-router-dom";
import { useSubscription } from "@/hooks/useSubscription";
import { usePermissions } from "@/contexts/PermissionsContext";

export interface NavItemConfig {
  title: string;
  url: string;
  icon: LucideIcon;
  resolvedUrl?: string;
}

export const navItems: NavItemConfig[] = [
  { title: "Dashboard", url: "/", icon: LayoutDashboard },
  { title: "Notifications", url: "/notifications", icon: Bell },
  { title: "Inquiries", url: "/trainer-leads", icon: Users },
  { title: "My Attendance & Payroll", url: "/my-attendance-payroll", icon: CalendarCheck },
  { title: "Members", url: "/members", icon: Users },
  { title: "Attendance", url: "/attendance", icon: CalendarCheck },
  { title: "Membership Plans", url: "/plans", icon: CreditCard },
  { title: "Features", url: "/features", icon: List },
  { title: "Pricing", url: "/pricing", icon: Wallet },
  { title: "Payments", url: "/payments", icon: IndianRupee },
  { title: "Inventory", url: "/inventory", icon: Package },
  { title: "Staff & Trainers", url: "/staff", icon: UserCog },
  { title: "Diet & Workout", url: "/diet-workout", icon: Apple },
  { title: "Roles", url: "/roles", icon: Users },
  { title: "Permissions", url: "/permissions", icon: Shield },
  { title: "Reports", url: "/reports", icon: BarChart3 },
  { title: "Contact Messages", url: "/contact-messages", icon: Mail },
  { title: "Coupons", url: "/coupons", icon: TicketPercent },
  { title: "Tournaments", url: "/tournaments", icon: Trophy },
  { title: "Global Tournaments", url: "/global-tournaments", icon: Trophy },
];

export const bottomItems: NavItemConfig[] = [
  { title: "Settings", url: "/settings", icon: Settings },
];

const FEATURE_REQUIREMENTS: Record<string, string> = {
  Members: "Member Management",
  "Membership Plans": "Membership Plans",
  Attendance: "Attendance",
  Payments: "Payments & Billing",
  Inventory: "Inventory Control",
  "Staff & Trainers": "staff",
  "Diet & Workout": "Diet & Workout Plans",
  Reports: "Reports & Analytics",
  Roles: "Access Control",
  Settings: "Gym Settings",
  Tournaments: "Tournament",
};

const PERMISSION_REQUIREMENTS: Record<string, string> = {
  Members: "view_members",
  "Membership Plans": "view_membership_plans",
  Attendance: "view_attendance",
  Inventory: "view_inventory",
  Payments: "view_payments",
  "Staff & Trainers": "view_staff",
  Roles: "view_roles",
  Reports: "view_reports",
  "Diet & Workout": "view_diet_workout_plans",
  Settings: "view_gym_settings",
  Tournaments: "view_tournaments",
};

const ADMIN_HIDDEN_URLS = new Set([
  "/attendance",
  "/staff",
  "/pricing",
  "/roles",
  "/diet-workout",
]);

const ADMIN_HIDDEN_TITLES = new Set([
  "Inventory",
  "Tournaments",
  "My Attendance & Payroll",
  "Inquiries",
]);

export function useVisibleNavItems() {
  const location = useLocation();
  const isAdmin = location.pathname.startsWith("/admin");
  const { hasFeature, isSubscriptionActive, loading: subscriptionLoading } = useSubscription();
  const { hasPermission, role, loading: permissionsLoading } = usePermissions();

  const filterItem = (item: NavItemConfig): (NavItemConfig & { resolvedUrl: string }) | null => {
    if (isAdmin && (ADMIN_HIDDEN_URLS.has(item.url) || ADMIN_HIDDEN_TITLES.has(item.title))) {
      return null;
    }

    if (!isAdmin && item.title === "Inquiries" && role?.name?.toLowerCase() !== "trainer") {
      return null;
    }

    if (!isAdmin && item.title === "Features") {
      return null;
    }

    if (!isAdmin) {
      if (subscriptionLoading || permissionsLoading) return null;

      if (item.title === "Notifications" && !isSubscriptionActive) return null;

      const requiredFeature = FEATURE_REQUIREMENTS[item.title];
      if (requiredFeature && !hasFeature(requiredFeature)) return null;

      if (item.title === "Permissions") return null;

      const requiredPermission = PERMISSION_REQUIREMENTS[item.title];
      if (requiredPermission && !hasPermission(requiredPermission)) return null;

      if (item.title === "Pricing" && !role?.isOwner && role?.name?.toLowerCase() !== "owner") {
        return null;
      }

      if (
        item.title === "My Attendance & Payroll" &&
        (role?.isOwner || role?.name === "SUPER_ADMIN" || role?.name?.toLowerCase() === "owner")
      ) {
        return null;
      }

      if (
        item.title === "Contact Messages" ||
        item.title === "Coupons" ||
        item.title === "Global Tournaments"
      ) {
        return null;
      }
    }

    let resolvedUrl = item.url;
    if (isAdmin) {
      resolvedUrl = item.url === "/" ? "/admin/dashboard" : `/admin${item.url}`;
    }

    return { ...item, resolvedUrl };
  };

  const visibleMainItems = navItems
    .map(filterItem)
    .filter((item): item is NavItemConfig & { resolvedUrl: string } => item !== null);

  const visibleBottomItems = bottomItems
    .map(filterItem)
    .filter((item): item is NavItemConfig & { resolvedUrl: string } => item !== null);

  return {
    isAdmin,
    visibleMainItems,
    visibleBottomItems,
    loading: !isAdmin && (subscriptionLoading || permissionsLoading),
  };
}
