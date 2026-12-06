import { useState, useEffect, useMemo } from "react";
import {
  QrCode,
  CheckCircle2,
  Clock,
  ChevronLeft,
  ChevronRight,
  LogIn,
  LogOut,
  XCircle,
} from "lucide-react";
import {
  format,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  getDay,
  addMonths,
  subMonths,
  isAfter,
  startOfDay,
  isBefore,
} from "date-fns";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useMemberPortal } from "./MemberLayout";
import { MemberQrScannerModal } from "@/components/attendance/MemberQrScannerModal";
import { attendanceService } from "@/services/attendanceService";
import { cn } from "@/lib/utils";

export default function MemberAttendance() {
  const { member, dashboardData, handleRefresh } = useMemberPortal();
  const attendanceList = dashboardData?.attendance || [];
  const memberJoinDateStr = dashboardData?.member?.join_date as string | undefined;
  const [scannerOpen, setScannerOpen] = useState(false);
  const [todayRecord, setTodayRecord] = useState<any | null>(null);
  const [loadingToday, setLoadingToday] = useState(true);
  const [currentMonth, setCurrentMonth] = useState<Date>(() => new Date());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() =>
    format(new Date(), "yyyy-MM-dd")
  );

  // Map YYYY-MM-DD -> attendance records
  const attendanceByDate = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const log of attendanceList) {
      const rawDate = log.attendance_date || log.date;
      if (!rawDate) continue;
      const dateKey = String(rawDate).slice(0, 10);
      const existing = map.get(dateKey) || [];
      existing.push(log);
      map.set(dateKey, existing);
    }
    return map;
  }, [attendanceList]);

  const monthDays = useMemo(() => {
    const start = startOfMonth(currentMonth);
    const end = endOfMonth(currentMonth);
    return eachDayOfInterval({ start, end });
  }, [currentMonth]);

  const leadingEmptyDays = getDay(startOfMonth(currentMonth));
  const todayStart = startOfDay(new Date());
  const joinStart = useMemo(() => {
    if (!memberJoinDateStr) return null;
    const parsed = new Date(memberJoinDateStr);
    return isNaN(parsed.getTime()) ? null : startOfDay(parsed);
  }, [memberJoinDateStr]);

  const selectedRecords = attendanceByDate.get(selectedDateKey) || [];
  const selectedDateObj = useMemo(() => {
    const [y, m, d] = selectedDateKey.split("-").map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  }, [selectedDateKey]);
  const isSelectedFuture = isAfter(startOfDay(selectedDateObj), todayStart);
  const isSelectedBeforeJoin = joinStart ? isBefore(startOfDay(selectedDateObj), joinStart) : false;

  const monthStats = useMemo(() => {
    let present = 0;
    let absent = 0;
    for (const day of monthDays) {
      const key = format(day, "yyyy-MM-dd");
      const dayStart = startOfDay(day);
      const isFuture = isAfter(dayStart, todayStart);
      const isBeforeJoin = joinStart ? isBefore(dayStart, joinStart) : false;
      if (attendanceByDate.has(key)) {
        present += 1;
      } else if (!isFuture && !isBeforeJoin) {
        absent += 1;
      }
    }
    return { present, absent };
  }, [monthDays, attendanceByDate, todayStart, joinStart]);

  const fetchTodayAttendance = async () => {
    try {
      const data = await attendanceService.getMemberTodayAttendance();
      setTodayRecord(data?.record || null);
    } catch (e) {
      console.warn("Failed to fetch today record:", e);
    } finally {
      setLoadingToday(false);
    }
  };

  useEffect(() => {
    fetchTodayAttendance();
  }, []);

  const handleScanSuccess = () => {
    fetchTodayAttendance();
    handleRefresh();
  };

  return (
    <div className="space-y-6 animate-in fade-in-50 duration-200">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Attendance & Check-in</h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Scan your gym's entrance QR to log check-ins, track workouts, and monitor streaks
        </p>
      </div>

      {/* TODAY'S ATTENDANCE STATUS CARD */}
      <Card className="border border-primary/20 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent overflow-hidden shadow-sm">
        <CardContent className="p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="h-12 w-12 rounded-2xl bg-primary/15 text-primary flex items-center justify-center shrink-0 border border-primary/25 shadow-sm">
                {todayRecord?.check_out_time ? (
                  <CheckCircle2 className="h-6 w-6 text-emerald-500" />
                ) : todayRecord ? (
                  <Clock className="h-6 w-6 text-primary animate-pulse" />
                ) : (
                  <QrCode className="h-6 w-6 text-primary" />
                )}
              </div>
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">
                    Today's Attendance Status
                  </span>
                  {todayRecord?.check_out_time ? (
                    <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-[10px] font-bold">
                      Completed
                    </Badge>
                  ) : todayRecord ? (
                    <Badge className="bg-primary/20 text-primary border border-primary/40 text-[10px] font-bold animate-pulse">
                      In Gym Now
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-[10px] text-muted-foreground font-medium">
                      Not Checked In
                    </Badge>
                  )}
                </div>

                <h3 className="text-base sm:text-lg font-bold text-foreground">
                  {todayRecord?.check_out_time
                    ? `Workout Completed (${todayRecord.duration || "Session Logged"})`
                    : todayRecord
                      ? `Checked In at ${todayRecord.check_in_time}`
                      : "Ready for your daily workout?"}
                </h3>

                <p className="text-xs text-muted-foreground">
                  {todayRecord?.check_out_time
                    ? `Checked in at ${todayRecord.check_in_time} • Checked out at ${todayRecord.check_out_time}. Great job!`
                    : todayRecord
                      ? "Your workout session is active. Don't forget to scan out when leaving!"
                      : "Scan the official QR standee at the gym entrance to log your presence."}
                </p>
              </div>
            </div>

            <Button
              onClick={() => setScannerOpen(true)}
              size="sm"
              className={
                todayRecord && !todayRecord.check_out_time
                  ? "bg-amber-500 hover:bg-amber-600 text-white gap-2 font-bold text-xs shrink-0 shadow-sm"
                  : "gradient-primary text-xs gap-2 font-bold shrink-0 shadow-sm"
              }
            >
              <QrCode className="h-4 w-4" />
              {todayRecord && !todayRecord.check_out_time
                ? "Scan QR to Check Out"
                : "Scan Gym QR"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* ATTENDANCE CALENDAR + SELECTED DATE IN/OUT */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base sm:text-lg">Attendance Calendar</CardTitle>
              <CardDescription className="text-xs">
                Tap any date to view check-in and check-out times
              </CardDescription>
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8 app-press"
                onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-xs sm:text-sm font-semibold min-w-[105px] text-center">
                {format(currentMonth, "MMMM yyyy")}
              </span>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8 app-press"
                onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Monthly Present / Absent Summary */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                Total Present
              </span>
              <span className="text-base font-bold text-emerald-600 dark:text-emerald-400">
                {monthStats.present}
              </span>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25">
              <span className="text-xs font-medium text-rose-600 dark:text-rose-400">
                Total Absent
              </span>
              <span className="text-base font-bold text-rose-600 dark:text-rose-400">
                {monthStats.absent}
              </span>
            </div>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-muted-foreground">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          {/* Calendar Grid */}
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: leadingEmptyDays }).map((_, i) => (
              <div key={`empty-${i}`} className="h-10 sm:h-11" />
            ))}
            {monthDays.map((day) => {
              const key = format(day, "yyyy-MM-dd");
              const dayStart = startOfDay(day);
              const isFuture = isAfter(dayStart, todayStart);
              const isBeforeJoin = joinStart ? isBefore(dayStart, joinStart) : false;
              const isPresent = attendanceByDate.has(key);
              const isAbsent = !isPresent && !isFuture && !isBeforeJoin;
              const isSelected = key === selectedDateKey;
              const isToday = key === format(todayStart, "yyyy-MM-dd");

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedDateKey(key)}
                  className={cn(
                    "relative h-10 sm:h-11 rounded-xl flex flex-col items-center justify-center text-xs font-medium app-press transition-all",
                    isPresent &&
                      "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 font-semibold",
                    isAbsent &&
                      "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20",
                    (isFuture || isBeforeJoin) &&
                      "text-muted-foreground/45 bg-muted/20",
                    isSelected && "ring-2 ring-primary ring-offset-1 ring-offset-background font-bold",
                    isToday && !isSelected && "border-primary/60"
                  )}
                >
                  <span>{format(day, "d")}</span>
                  {isPresent && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-0.5" />
                  )}
                  {isAbsent && (
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500/80 mt-0.5" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="flex items-center justify-center gap-4 pt-1 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              Present
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
              Absent
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full ring-2 ring-primary" />
              Selected
            </span>
          </div>

          {/* Selected Date In & Out Details */}
          <div className="pt-3 border-t border-border space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-semibold text-foreground">
                {format(selectedDateObj, "EEE, dd MMM yyyy")}
              </span>
              {selectedRecords.length > 0 ? (
                <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-[11px]">
                  Present
                </Badge>
              ) : isSelectedFuture || isSelectedBeforeJoin ? (
                <Badge variant="outline" className="text-[11px] text-muted-foreground">
                  No Data
                </Badge>
              ) : (
                <Badge className="bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-[11px]">
                  Absent
                </Badge>
              )}
            </div>

            {selectedRecords.length > 0 ? (
              <div className="space-y-2">
                {selectedRecords.map((rec: any, idx: number) => (
                  <div
                    key={rec.id || idx}
                    className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-muted/40 border border-border/60 text-center"
                  >
                    <div>
                      <span className="text-[11px] text-muted-foreground flex items-center justify-center gap-1">
                        <LogIn className="h-3 w-3 text-emerald-500" />
                        In Time
                      </span>
                      <p className="text-xs sm:text-sm font-bold text-foreground mt-0.5">
                        {rec.check_in_time || "—"}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-muted-foreground flex items-center justify-center gap-1">
                        <LogOut className="h-3 w-3 text-amber-500" />
                        Out Time
                      </span>
                      <p className="text-xs sm:text-sm font-bold text-foreground mt-0.5">
                        {rec.check_out_time || "Active"}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-muted-foreground flex items-center justify-center gap-1">
                        <Clock className="h-3 w-3 text-primary" />
                        Duration
                      </span>
                      <p className="text-xs sm:text-sm font-bold text-foreground mt-0.5">
                        {rec.duration || "—"}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-2.5 p-3 rounded-xl bg-muted/30 border border-border/50 text-xs text-muted-foreground">
                <XCircle className="h-4 w-4 text-rose-500/70 shrink-0" />
                <span>
                  {isSelectedFuture
                    ? "Upcoming date — no check-in recorded yet."
                    : isSelectedBeforeJoin
                      ? "Date is before your membership join date."
                      : "No check-in recorded on this date."}
                </span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* QR CAMERA SCANNER MODAL */}
      <MemberQrScannerModal
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        onSuccess={handleScanSuccess}
        gymName={member?.gym_name}
      />
    </div>
  );
}
