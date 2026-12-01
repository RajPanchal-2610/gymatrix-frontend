import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  CalendarClock,
  PlusCircle,
  Edit3,
  Clock,
  Calendar,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Loader2,
  FileText
} from "lucide-react";
import { attendanceService } from "@/services/attendanceService";
import { GymStaffAttendanceRequest } from "@/types/gym";
import { toast } from "sonner";
import { format } from "date-fns";

interface StaffAttendanceRequestModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  initialDate?: string;
  initialAttendanceId?: number;
  initialCheckIn?: string;
  initialCheckOut?: string;
}

export function StaffAttendanceRequestModal({
  open,
  onOpenChange,
  onSuccess,
  initialDate,
  initialAttendanceId,
  initialCheckIn,
  initialCheckOut
}: StaffAttendanceRequestModalProps) {
  const [activeTab, setActiveTab] = useState<string>("new");

  // Form State
  const [attendanceDate, setAttendanceDate] = useState<string>(
    initialDate || format(new Date(), "yyyy-MM-dd")
  );
  const [checkInTime, setCheckInTime] = useState<string>(
    initialCheckIn ? initialCheckIn.slice(0, 5) : ""
  );
  const [checkOutTime, setCheckOutTime] = useState<string>(
    initialCheckOut ? initialCheckOut.slice(0, 5) : ""
  );
  const [reason, setReason] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);

  // History State
  const [requests, setRequests] = useState<GymStaffAttendanceRequest[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(false);

  useEffect(() => {
    if (open) {
      if (initialDate) setAttendanceDate(initialDate);
      setCheckInTime(initialCheckIn ? initialCheckIn.slice(0, 5) : "");
      setCheckOutTime(initialCheckOut ? initialCheckOut.slice(0, 5) : "");
      fetchHistory();
    }
  }, [open, initialDate, initialCheckIn, initialCheckOut]);

  const fetchHistory = async () => {
    setLoadingHistory(true);
    try {
      const data = await attendanceService.getMyStaffAttendanceRequests();
      setRequests(data || []);
    } catch (err: any) {
      console.error("Failed to load requests history:", err);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      toast.error("Please enter a clear reason for your regularization request.");
      return;
    }

    if (!checkInTime && !checkOutTime) {
      toast.error("Please provide at least a Check-In or Check-Out time.");
      return;
    }

    setSubmitting(true);
    try {
      // Auto-detect whether this request is an ADD or an EDIT based on what is being submitted vs what already existed
      const hadIn = Boolean(initialCheckIn);
      const hadOut = Boolean(initialCheckOut);

      const hasNewIn = Boolean(checkInTime);
      const hasNewOut = Boolean(checkOutTime);

      const inChanged = hasNewIn && checkInTime !== (initialCheckIn ? initialCheckIn.slice(0, 5) : "");
      const outChanged = hasNewOut && checkOutTime !== (initialCheckOut ? initialCheckOut.slice(0, 5) : "");

      if (!inChanged && !outChanged) {
        toast.error("Please add or modify at least Check-In or Check-Out time.");
        setSubmitting(false);
        return;
      }

      let autoType: 'ADD' | 'EDIT' = 'ADD';

      if (!initialAttendanceId) {
        autoType = 'ADD';
      } else if (outChanged && !hadOut && !inChanged) {
        // Adding punch out to an existing punch in
        autoType = 'ADD';
      } else if (inChanged && !hadIn && !outChanged) {
        // Adding punch in to an existing punch out
        autoType = 'ADD';
      } else if (!hadIn && !hadOut) {
        autoType = 'ADD';
      } else {
        autoType = 'EDIT';
      }

      const payload = {
        request_type: autoType,
        attendance_id: initialAttendanceId || null,
        attendance_date: attendanceDate,
        check_in_time: inChanged ? `${checkInTime}:00`.slice(0, 8) : undefined,
        check_out_time: outChanged ? `${checkOutTime}:00`.slice(0, 8) : undefined,
        reason: reason.trim(),
      };

      const res = await attendanceService.createStaffAttendanceRequest(payload);
      toast.success(res.message || "Attendance request submitted for approval!");
      setReason("");
      setActiveTab("history");
      fetchHistory();
      if (onSuccess) onSuccess();
    } catch (err: any) {
      toast.error(err.message || "Failed to submit request");
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'APPROVED':
        return (
          <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 gap-1 font-semibold text-[11px]">
            <CheckCircle2 className="h-3 w-3" /> Approved
          </Badge>
        );
      case 'REJECTED':
        return (
          <Badge className="bg-destructive/15 text-destructive border-destructive/30 gap-1 font-semibold text-[11px]">
            <XCircle className="h-3 w-3" /> Rejected
          </Badge>
        );
      default:
        return (
          <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30 gap-1 font-semibold text-[11px]">
            <AlertCircle className="h-3 w-3" /> Pending Review
          </Badge>
        );
    }
  };

  const analyzePunchRequest = (req: GymStaffAttendanceRequest) => {
    const existing = req.existing_attendance;
    const reqIn = req.check_in_time ? req.check_in_time.slice(0, 5) : null;
    const reqOut = req.check_out_time ? req.check_out_time.slice(0, 5) : null;

    const beforeIn = req.status === 'PENDING'
      ? (existing?.check_in_time ? existing.check_in_time.slice(0, 5) : null)
      : (req.previous_check_in_time ? req.previous_check_in_time.slice(0, 5) : null);
    const beforeOut = req.status === 'PENDING'
      ? (existing?.check_out_time ? existing.check_out_time.slice(0, 5) : null)
      : (req.previous_check_out_time ? req.previous_check_out_time.slice(0, 5) : null);

    let inChanged = false;
    let outChanged = false;

    if (req.status !== 'PENDING') {
      inChanged = Boolean(reqIn);
      outChanged = Boolean(reqOut);
    } else if (existing) {
      if (reqIn && reqIn !== beforeIn) inChanged = true;
      if (reqOut && reqOut !== beforeOut) outChanged = true;
      if (!inChanged && !outChanged) {
        if (reqIn && !reqOut) inChanged = true;
        else if (reqOut && !reqIn) outChanged = true;
        else {
          inChanged = Boolean(reqIn);
          outChanged = Boolean(reqOut);
        }
      }
    } else {
      inChanged = Boolean(reqIn);
      outChanged = Boolean(reqOut);
    }

    const scope: 'IN_ONLY' | 'OUT_ONLY' | 'BOTH' =
      inChanged && !outChanged ? 'IN_ONLY' :
        !inChanged && outChanged ? 'OUT_ONLY' : 'BOTH';

    const isInAdd = Boolean(reqIn && !beforeIn);
    const isOutAdd = Boolean(reqOut && !beforeOut);

    let isAdd = req.request_type === 'ADD';
    let label = isAdd ? 'Add Missed Punch' : 'Edit Punch Times';

    if (scope === 'IN_ONLY') {
      isAdd = isInAdd;
      label = isAdd ? 'Add Check-In' : 'Edit Check-In';
    } else if (scope === 'OUT_ONLY') {
      isAdd = isOutAdd;
      label = isAdd ? 'Add Check-Out' : 'Edit Check-Out';
    } else {
      if (isInAdd && isOutAdd) {
        isAdd = true;
        label = 'Add Both Punches';
      } else if (isInAdd || isOutAdd) {
        isAdd = true;
        label = isInAdd ? 'Add In & Edit Out' : 'Edit In & Add Out';
      } else {
        isAdd = false;
        label = 'Edit Both Punches';
      }
    }

    return { scope, isAdd, label, isInAdd, isOutAdd };
  };

  const getTypeBadge = (req: GymStaffAttendanceRequest) => {
    const { isAdd, label } = analyzePunchRequest(req);

    if (isAdd) {
      return (
        <span className="inline-flex items-center gap-1 font-bold text-xs text-emerald-600 dark:text-emerald-400">
          <PlusCircle className="h-3.5 w-3.5" /> {label}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 font-bold text-xs text-blue-600 dark:text-blue-400">
        <Edit3 className="h-3.5 w-3.5" /> {label}
      </span>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px] p-0 overflow-hidden border border-border shadow-2xl">
        <DialogHeader className="p-5 pb-3 bg-muted/30 border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <CalendarClock className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold">Punch Regularization Request</DialogTitle>
              <DialogDescription className="text-xs">
                Add or edit your shift check-in and check-out times for management approval
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <div className="px-5 pt-3 border-b border-border bg-background">
            <TabsList className="grid w-full grid-cols-2 h-9">
              <TabsTrigger value="new" className="text-xs font-semibold">
                Submit Request
              </TabsTrigger>
              <TabsTrigger value="history" className="text-xs font-semibold gap-1.5">
                My Requests History
                {requests.filter(r => r.status === 'PENDING').length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-600">
                    {requests.filter(r => r.status === 'PENDING').length}
                  </span>
                )}
              </TabsTrigger>
            </TabsList>
          </div>

          {/* TAB 1: SUBMIT NEW REQUEST */}
          <TabsContent value="new" className="p-5 pt-4 space-y-4 m-0">
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Target Date Header */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-primary" />
                  Target Date
                </Label>
                <Input
                  type="date"
                  value={attendanceDate}
                  max={format(new Date(), "yyyy-MM-dd")}
                  onChange={(e) => setAttendanceDate(e.target.value)}
                  className="h-9 text-xs"
                  required
                />
              </div>

              {/* CURRENT PUNCH STATUS BANNER FOR THIS DATE */}
              <div className="p-2.5 rounded-lg border border-border/70 bg-muted/20 text-xs space-y-1">
                <div className="text-[10px] uppercase font-bold text-muted-foreground flex items-center justify-between">
                  <span>Current Punch on {attendanceDate}</span>
                  {initialCheckIn || initialCheckOut ? (
                    <Badge variant="outline" className="text-[10px] py-0 px-1.5 h-4 bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
                      Record Found
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-[10px] py-0 px-1.5 h-4 text-destructive border-destructive/20">
                      Not Checked In & Out
                    </Badge>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-foreground font-medium pt-0.5 text-[11px]">
                  <span>
                    <strong className="text-muted-foreground font-semibold">In:</strong>{" "}
                    {initialCheckIn ? (
                      <span className="font-semibold text-foreground">{initialCheckIn.slice(0, 5)}</span>
                    ) : (
                      <span className="text-destructive font-semibold italic">Not Checked In</span>
                    )}
                  </span>
                  <span>•</span>
                  <span>
                    <strong className="text-muted-foreground font-semibold">Out:</strong>{" "}
                    {initialCheckOut ? (
                      <span className="font-semibold text-foreground">{initialCheckOut.slice(0, 5)}</span>
                    ) : (
                      <span className="text-amber-600 dark:text-amber-400 font-semibold italic">Not Checked Out</span>
                    )}
                  </span>
                </div>
              </div>

              {/* DIRECT ADD / EDIT SECTIONS FOR CHECK-IN AND CHECK-OUT */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* CHECK-IN CARD */}
                <div className="p-3 rounded-xl border border-border bg-card/60 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold flex items-center gap-1.5 text-foreground">
                      <Clock className="h-3.5 w-3.5 text-emerald-500" />
                      Check-In
                    </span>
                    {initialCheckIn ? (
                      <Badge variant="outline" className="text-[10px] py-0 px-1.5 h-4 bg-emerald-500/10 text-emerald-600 border-emerald-500/20 font-semibold">
                        {initialCheckIn.slice(0, 5)}
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px] py-0 px-1.5 h-4 text-destructive border-destructive/20 font-semibold">
                        Not Checked In
                      </Badge>
                    )}
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold text-muted-foreground">
                      {initialCheckIn ? "Edit Check-In Time" : "Add Check-In Time"}
                    </Label>
                    <Input
                      type="time"
                      value={checkInTime}
                      onChange={(e) => setCheckInTime(e.target.value)}
                      className="h-9 text-xs bg-background"
                      placeholder="Select check-in time"
                    />
                  </div>
                </div>

                {/* CHECK-OUT CARD */}
                <div className="p-3 rounded-xl border border-border bg-card/60 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold flex items-center gap-1.5 text-foreground">
                      <Clock className="h-3.5 w-3.5 text-amber-500" />
                      Check-Out
                    </span>
                    {initialCheckOut ? (
                      <Badge variant="outline" className="text-[10px] py-0 px-1.5 h-4 bg-emerald-500/10 text-emerald-600 border-emerald-500/20 font-semibold">
                        {initialCheckOut.slice(0, 5)}
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px] py-0 px-1.5 h-4 text-amber-600 dark:text-amber-400 border-amber-500/30 font-semibold">
                        Not Checked Out
                      </Badge>
                    )}
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold text-muted-foreground">
                      {initialCheckOut ? "Edit Check-Out Time" : "Add Check-Out Time"}
                    </Label>
                    <Input
                      type="time"
                      value={checkOutTime}
                      onChange={(e) => setCheckOutTime(e.target.value)}
                      className="h-9 text-xs bg-background"
                      placeholder="Select check-out time"
                    />
                  </div>
                </div>
              </div>

              {/* REASON */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                  Reason for Regularization *
                </Label>
                <Textarea
                  placeholder="e.g. Forgot phone at home, Assisted member on floor until 7 PM, or technical glitch during exit scan..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="text-xs min-h-[75px] resize-none"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onOpenChange(false)}
                  className="text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={submitting}
                  className="gradient-primary text-xs font-semibold gap-1.5"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Submit for Approval
                </Button>
              </div>
            </form>
          </TabsContent>

          {/* TAB 2: MY REQUEST HISTORY */}
          <TabsContent value="history" className="p-5 pt-3 m-0 space-y-3">
            {loadingHistory ? (
              <div className="py-12 flex flex-col items-center justify-center text-xs text-muted-foreground gap-2">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
                Loading your request history...
              </div>
            ) : requests.length === 0 ? (
              <div className="py-12 text-center text-muted-foreground space-y-1">
                <CalendarClock className="h-8 w-8 mx-auto text-muted-foreground/40 mb-2" />
                <p className="text-xs font-semibold text-foreground">No Requests Found</p>
                <p className="text-[11px]">
                  You have not submitted any punch regularization requests yet.
                </p>
              </div>
            ) : (
              <div className="max-h-[320px] overflow-y-auto space-y-2.5 pr-1">
                {requests.map((req) => (
                  <div
                    key={req.id}
                    className="p-3 rounded-lg border border-border bg-card/60 hover:bg-muted/30 transition-colors space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      {getTypeBadge(req)}
                      {getStatusBadge(req.status)}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground text-[11px]">
                      <span className="flex items-center gap-1 font-medium text-foreground">
                        <Calendar className="h-3 w-3 text-primary" />
                        {req.attendance_date}
                      </span>
                      {(() => {
                        const { scope } = analyzePunchRequest(req);
                        if (scope === 'IN_ONLY') {
                          return (
                            <span className="flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                              <Clock className="h-3 w-3" />
                              Requested In: {req.check_in_time ? req.check_in_time.slice(0, 5) : 'Not Checked In'}
                            </span>
                          );
                        } else if (scope === 'OUT_ONLY') {
                          return (
                            <span className="flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                              <Clock className="h-3 w-3" />
                              Requested Out: {req.check_out_time ? req.check_out_time.slice(0, 5) : 'Not Checked Out'}
                            </span>
                          );
                        } else {
                          return (
                            <span className="flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              Requested: In: {req.check_in_time ? req.check_in_time.slice(0, 5) : 'Not Checked In'} • Out: {req.check_out_time ? req.check_out_time.slice(0, 5) : 'Not Checked Out'}
                            </span>
                          );
                        }
                      })()}
                    </div>

                    {(() => {
                      const { scope } = analyzePunchRequest(req);
                      const beforeIn = req.status === 'PENDING'
                        ? req.existing_attendance?.check_in_time
                        : (req.previous_check_in_time ?? null);
                      const beforeOut = req.status === 'PENDING'
                        ? req.existing_attendance?.check_out_time
                        : (req.previous_check_out_time ?? null);

                      return (
                        <div className="text-[10px] bg-muted/60 p-1.5 rounded border border-border/60 text-muted-foreground flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-foreground">Original punch (Before):</span>
                          {scope === 'IN_ONLY' ? (
                            <span>In: {beforeIn ? beforeIn.slice(0, 5) : 'Not Checked In'}</span>
                          ) : scope === 'OUT_ONLY' ? (
                            <span>Out: {beforeOut ? beforeOut.slice(0, 5) : 'Not Checked Out'}</span>
                          ) : (
                            <>
                              <span>In: {beforeIn ? beforeIn.slice(0, 5) : 'Not Checked In'}</span>
                              <span>•</span>
                              <span>Out: {beforeOut ? beforeOut.slice(0, 5) : 'Not Checked Out'}</span>
                            </>
                          )}
                        </div>
                      );
                    })()}

                    <p className="text-[11px] text-muted-foreground bg-muted/40 p-2 rounded border border-border/50">
                      <span className="font-semibold text-foreground">Reason:</span> {req.reason}
                    </p>

                    {req.reviewer_note && (
                      <p className="text-[11px] text-primary/90 bg-primary/5 p-2 rounded border border-primary/20">
                        <span className="font-semibold">Reviewer Note:</span> {req.reviewer_note}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
