import { useState, useEffect } from "react";
import { Calendar, Clock, UserCheck, Search, Filter, CalendarClock, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatCard } from "@/components/dashboard/StatCard";
import { usePermissions } from "@/contexts/PermissionsContext";
import { useGym } from "@/hooks/useGym";
import { attendanceService } from "@/services/attendanceService";
import { toast } from "sonner";
import { format, subDays, startOfWeek, endOfWeek, startOfMonth, endOfMonth } from "date-fns";
import { Loader2 } from "lucide-react";
import { AttendanceQrConfigDialog } from "@/components/attendance/AttendanceQrConfigDialog";
import { StaffAttendanceRequestsManager } from "@/components/attendance/StaffAttendanceRequestsManager";
export default function Attendance() {
  const { hasPermission, role } = usePermissions();
  const { gymId } = useGym();
  const [mainTab, setMainTab] = useState<"members" | "staff-requests">("members");
  const [pendingStaffRequestsCount, setPendingStaffRequestsCount] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDate, setSelectedDate] = useState("today");

  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const canViewPunchRequests =
    hasPermission('view_punch_requests') ||
    hasPermission('review_punch_requests') ||
    hasPermission('view_staff_attendance') ||
    hasPermission('manage_staff_attendance') ||
    hasPermission('mark_attendance') ||
    hasPermission('edit_staff');

  const canManageQrConfig =
    hasPermission('manage_attendance_qr') ||
    hasPermission('manage_attendance') ||
    hasPermission('edit_gym_settings');

  useEffect(() => {
    if (gymId) fetchAttendance();
  }, [gymId, selectedDate]);

  useEffect(() => {
    if (gymId && canViewPunchRequests) {
      attendanceService.getAllStaffAttendanceRequests("PENDING")
        .then(res => setPendingStaffRequestsCount(Array.isArray(res) ? res.length : 0))
        .catch(() => {});
    }
  }, [gymId, mainTab, canViewPunchRequests]);

  const fetchAttendance = async () => {
    setLoading(true);
    try {
      const today = new Date();
      let date: string | undefined = undefined;
      let startDate: string | undefined = undefined;
      let endDate: string | undefined = undefined;

      if (selectedDate === "today") {
        date = format(today, "yyyy-MM-dd");
      } else if (selectedDate === "yesterday") {
        date = format(subDays(today, 1), "yyyy-MM-dd");
      } else if (selectedDate === "week") {
        startDate = format(startOfWeek(today), "yyyy-MM-dd");
        endDate = format(endOfWeek(today), "yyyy-MM-dd");
      } else if (selectedDate === "month") {
        startDate = format(startOfMonth(today), "yyyy-MM-dd");
        endDate = format(endOfMonth(today), "yyyy-MM-dd");
      }

      const data = await attendanceService.getMemberAttendance(date, startDate, endDate);
      setRecords(data || []);
    } catch (error: any) {
      toast.error("Failed to load attendance: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  const filteredRecords = records.filter(r =>
    r.member?.full_name?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const currentlyIn = records.filter((r) => !r.check_out_time).length;

  return (
    <Tabs value={mainTab} onValueChange={(val: any) => setMainTab(val)} className="w-full space-y-6">
      {/* Top Header with Tab Switcher & QR Dialog */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Attendance & Check-Ins</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Monitor real-time gym check-ins, active floor capacity, and review staff regularization punch requests
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <TabsList className="h-9 p-1 bg-muted/60">
            <TabsTrigger value="members" className="text-xs font-semibold gap-1.5">
              <UserCheck className="h-3.5 w-3.5" />
              <span>Member Attendance</span>
            </TabsTrigger>
            {canViewPunchRequests && (
              <TabsTrigger value="staff-requests" className="text-xs font-semibold gap-1.5">
                <CalendarClock className="h-3.5 w-3.5" />
                <span>Staff Punch Requests</span>
                {pendingStaffRequestsCount > 0 && (
                  <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-600">
                    {pendingStaffRequestsCount}
                  </span>
                )}
              </TabsTrigger>
            )}
          </TabsList>

          {mainTab === "members" && canManageQrConfig && <AttendanceQrConfigDialog gymId={gymId} />}
        </div>
      </div>

      <TabsContent value="members" className="m-0 space-y-6">

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <StatCard
          title={`Total Check-ins ${selectedDate.charAt(0).toUpperCase() + selectedDate.slice(1)}`}
          value={records.length}
          icon={UserCheck}
          iconClassName="gradient-primary"
        />
        <StatCard
          title="Currently In Gym"
          value={currentlyIn}
          change="Active right now"
          changeType="neutral"
          icon={Clock}
          iconClassName="bg-success"
        />
        <StatCard
          title="Average Session"
          value="1h 15m"
          change="Estimate"
          changeType="neutral"
          icon={Calendar}
          iconClassName="bg-primary"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4 mb-6">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search members..."
            className="pl-9"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <Select value={selectedDate} onValueChange={setSelectedDate}>
          <SelectTrigger className="w-[180px]">
            <Calendar className="h-4 w-4 mr-2" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="today">Today</SelectItem>
            <SelectItem value="yesterday">Yesterday</SelectItem>
            <SelectItem value="week">This Week</SelectItem>
            <SelectItem value="month">This Month</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline">
          <Filter className="h-4 w-4 mr-2" />
          Export
        </Button>
      </div>

      {/* Attendance Table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">Check-in Records</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {/* Desktop Table View */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="px-4 py-3 text-sm font-medium text-muted-foreground">Member</th>
                  <th className="px-4 py-3 text-sm font-medium text-muted-foreground">Check-in</th>
                  <th className="px-4 py-3 text-sm font-medium text-muted-foreground">Check-out</th>
                  <th className="px-4 py-3 text-sm font-medium text-muted-foreground">Duration</th>
                  <th className="px-4 py-3 text-sm font-medium text-muted-foreground">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center">
                      <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
                    </td>
                  </tr>
                ) : filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-muted-foreground">
                      No attendance records found.
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((record) => (
                    <tr key={record.id} className="hover:bg-muted/50 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-9 w-9">
                            <AvatarImage src={record.member?.image_url || "/placeholder.svg"} />
                            <AvatarFallback className="bg-primary/10 text-primary text-xs font-medium">
                              {record.member?.full_name?.substring(0, 2).toUpperCase() || "M"}
                            </AvatarFallback>
                          </Avatar>
                          <span className="font-medium">{record.member?.full_name || "Unknown"}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1 text-sm">
                          <Clock className="h-3.5 w-3.5 text-success" />
                          {record.check_in_time}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {record.check_out_time ? (
                          <div className="flex items-center gap-1 text-sm">
                            <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                            {record.check_out_time}
                          </div>
                        ) : (
                          <span className="text-sm text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {record.duration || "—"}
                      </td>
                      <td className="px-4 py-3">
                        {record.check_out_time ? (
                          <Badge variant="secondary">Completed</Badge>
                        ) : (
                          <Badge className="bg-success/10 text-success hover:bg-success/20">
                            In Gym
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Card View */}
          <div className="block md:hidden p-3 space-y-3 bg-muted/20">
            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="rounded-xl border border-border bg-card p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <Skeleton className="h-9 w-9 rounded-full" />
                        <Skeleton className="h-4 w-28" />
                      </div>
                      <Skeleton className="h-5 w-16 rounded-full" />
                    </div>
                    <Skeleton className="h-12 w-full rounded-lg" />
                  </div>
                ))}
              </div>
            ) : filteredRecords.length === 0 ? (
              <div className="py-8 text-center text-muted-foreground text-sm bg-card rounded-xl border border-border">
                No attendance records found.
              </div>
            ) : (
              filteredRecords.map((record) => (
                <div key={record.id} className="rounded-xl border border-border bg-card p-4 space-y-2.5 shadow-sm hover:border-primary/30 transition-all">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar className="h-9 w-9 shrink-0">
                        <AvatarImage src={record.member?.image_url || "/placeholder.svg"} />
                        <AvatarFallback className="bg-primary/10 text-primary text-xs font-medium">
                          {record.member?.full_name?.substring(0, 2).toUpperCase() || "M"}
                        </AvatarFallback>
                      </Avatar>
                      <span className="font-semibold text-sm truncate">{record.member?.full_name || "Unknown"}</span>
                    </div>
                    {record.check_out_time ? (
                      <Badge variant="secondary" className="shrink-0 text-xs">Completed</Badge>
                    ) : (
                      <Badge className="bg-success/10 text-success hover:bg-success/20 shrink-0 text-xs">
                        In Gym
                      </Badge>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2 py-2 px-3 rounded-lg bg-muted/40 text-xs text-center">
                    <div>
                      <span className="text-muted-foreground block text-[11px]">Check-in</span>
                      <span className="font-medium text-foreground flex items-center justify-center gap-1 mt-0.5">
                        <Clock className="h-3 w-3 text-success" />
                        {record.check_in_time}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block text-[11px]">Check-out</span>
                      <span className="font-medium text-foreground flex items-center justify-center gap-1 mt-0.5">
                        {record.check_out_time ? (
                          <>
                            <Clock className="h-3 w-3 text-muted-foreground" />
                            {record.check_out_time}
                          </>
                        ) : "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block text-[11px]">Duration</span>
                      <span className="font-medium text-foreground mt-0.5 block">{record.duration || "—"}</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
      </TabsContent>

      <TabsContent value="staff-requests" className="m-0">
        <StaffAttendanceRequestsManager />
      </TabsContent>
    </Tabs>
  );
}
