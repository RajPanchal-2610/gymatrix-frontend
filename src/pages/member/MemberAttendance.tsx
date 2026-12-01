import { useState, useEffect } from "react";
import {
  CalendarCheck,
  Flame,
  QrCode,
  CheckCircle2,
  Clock,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  MapPin,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useMemberPortal } from "./MemberLayout";
import { MemberQrScannerModal } from "@/components/attendance/MemberQrScannerModal";
import { attendanceService } from "@/services/attendanceService";

export default function MemberAttendance() {
  const { member, dashboardData, handleRefresh } = useMemberPortal();
  const attendanceList = dashboardData?.attendance || [];
  const [scannerOpen, setScannerOpen] = useState(false);
  const [todayRecord, setTodayRecord] = useState<any | null>(null);
  const [loadingToday, setLoadingToday] = useState(true);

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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Attendance & Check-in</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Scan your gym's entrance QR to log check-ins, track workouts, and monitor streaks
          </p>
        </div>
        <Button
          onClick={() => setScannerOpen(true)}
          className="gradient-primary text-xs gap-2 font-semibold h-9 shadow-md shrink-0"
        >
          <QrCode className="h-4 w-4" />
          <span>
            {todayRecord && !todayRecord.check_out_time
              ? "Scan QR to Check Out"
              : "Scan QR to Check In"}
          </span>
        </Button>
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

      {/* ATTENDANCE HISTORY LIST */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base sm:text-lg">Check-in Sessions</CardTitle>
              <CardDescription>
                Turnstile, entrance QR, and verified front-desk logs
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-xs font-semibold gap-1 bg-primary/10 text-primary border-primary/20">
                <Flame className="h-3 w-3 text-primary" /> Total: {attendanceList.length} Visits
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {attendanceList.length === 0 ? (
            <div className="text-center py-12 space-y-3">
              <CalendarCheck className="h-10 w-10 mx-auto text-muted-foreground/60" />
              <div className="space-y-1">
                <p className="text-sm font-semibold">No attendance records logged yet</p>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  Your visits will show here automatically as you scan the gym entrance QR code.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setScannerOpen(true)}
                className="gap-1.5 text-xs mt-2"
              >
                <QrCode className="h-3.5 w-3.5 text-primary" />
                Scan First Check-In
              </Button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {attendanceList.map((log: any, idx: number) => (
                <div
                  key={log.id || idx}
                  className="flex items-center justify-between p-3.5 rounded-xl border border-border hover:bg-muted/30 transition-colors text-xs sm:text-sm"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-8 w-8 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center font-bold text-xs flex-shrink-0">
                      ✓
                    </div>
                    <div>
                      <p className="font-semibold text-foreground">{log.attendance_date || log.date}</p>
                      <p className="text-xs text-muted-foreground">
                        {log.check_in_time ? `In: ${log.check_in_time}` : "Front Desk Access"}
                        {log.check_out_time ? ` • Out: ${log.check_out_time}` : ""}
                        {log.duration ? ` (${log.duration})` : ""}
                      </p>
                    </div>
                  </div>
                  <Badge variant="outline" className="bg-emerald-500/10 text-emerald-500 border-emerald-500/30">
                    Present
                  </Badge>
                </div>
              ))}
            </div>
          )}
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
