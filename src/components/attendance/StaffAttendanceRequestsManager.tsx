import { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CalendarClock,
  Check,
  X,
  Loader2,
  Clock,
  Calendar,
  User,
  PlusCircle,
  Edit3,
  Trash2,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Filter,
  RefreshCw,
  ArrowRight
} from "lucide-react";
import { cn } from "@/lib/utils";
import { usePermissions } from "@/contexts/PermissionsContext";
import { attendanceService } from "@/services/attendanceService";
import { GymStaffAttendanceRequest } from "@/types/gym";
import { toast } from "sonner";
import { format } from "date-fns";

export function StaffAttendanceRequestsManager() {
  const { hasPermission } = usePermissions();
  const canReviewRequests =
    hasPermission('review_punch_requests') ||
    hasPermission('manage_staff_attendance') ||
    hasPermission('mark_attendance') ||
    hasPermission('edit_staff');

  const [requests, setRequests] = useState<GymStaffAttendanceRequest[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<string>("PENDING");

  // Review Dialog State
  const [reviewModalOpen, setReviewModalOpen] = useState<boolean>(false);
  const [selectedRequest, setSelectedRequest] = useState<GymStaffAttendanceRequest | null>(null);
  const [reviewAction, setReviewAction] = useState<'APPROVE' | 'REJECT'>('APPROVE');
  const [reviewerNote, setReviewerNote] = useState<string>("");
  const [processing, setProcessing] = useState<boolean>(false);

  useEffect(() => {
    fetchRequests();
  }, [statusFilter]);

  const fetchRequests = async () => {
    setLoading(true);
    try {
      const data = await attendanceService.getAllStaffAttendanceRequests(statusFilter);
      setRequests(data || []);
    } catch (err: any) {
      toast.error("Failed to load staff requests: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenReview = (request: GymStaffAttendanceRequest, action: 'APPROVE' | 'REJECT') => {
    setSelectedRequest(request);
    setReviewAction(action);
    setReviewerNote(action === 'APPROVE' ? 'Approved by management.' : '');
    setReviewModalOpen(true);
  };

  const handleConfirmReview = async () => {
    if (!selectedRequest) return;
    setProcessing(true);
    try {
      const res = await attendanceService.reviewStaffAttendanceRequest(
        selectedRequest.id,
        reviewAction,
        reviewerNote
      );
      toast.success(res.message || `Request ${reviewAction.toLowerCase()}d!`);
      setReviewModalOpen(false);
      setSelectedRequest(null);
      fetchRequests();
    } catch (err: any) {
      toast.error(err.message || "Failed to update request");
    } finally {
      setProcessing(false);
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
      if (reqIn && reqIn !== beforeIn) {
        inChanged = true;
      }
      if (reqOut && reqOut !== beforeOut) {
        outChanged = true;
      }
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

    // A punch is an ADD if it was missing previously; it is an EDIT if it already existed and changed
    const isInAdd = Boolean(reqIn && !beforeIn);
    const isOutAdd = Boolean(reqOut && !beforeOut);
    const isInEdit = Boolean(reqIn && beforeIn && reqIn !== beforeIn);
    const isOutEdit = Boolean(reqOut && beforeOut && reqOut !== beforeOut);

    let isAdd = req.request_type === 'ADD';
    let label = isAdd ? 'Add Punches' : 'Edit Punches';

    if (scope === 'IN_ONLY') {
      isAdd = isInAdd;
      label = isAdd ? 'Add Check-In' : 'Edit Check-In';
    } else if (scope === 'OUT_ONLY') {
      isAdd = isOutAdd;
      label = isAdd ? 'Add Check-Out' : 'Edit Check-Out';
    } else {
      // BOTH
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

    return {
      scope,
      isAdd,
      label,
      isInAdd,
      isOutAdd,
      isInEdit,
      isOutEdit
    };
  };

  const getTypeBadge = (req: GymStaffAttendanceRequest) => {
    if (req.request_type === 'DELETE') {
      return (
        <Badge variant="outline" className="bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20 gap-1 text-[11px] font-bold">
          <Trash2 className="h-3 w-3" /> Delete Punch
        </Badge>
      );
    }

    const { isAdd, label } = analyzePunchRequest(req);

    return (
      <Badge
        variant="outline"
        className={cn(
          "gap-1 text-[11px] font-bold",
          isAdd
            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
            : "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20"
        )}
      >
        {isAdd ? <PlusCircle className="h-3 w-3" /> : <Edit3 className="h-3 w-3" />} {label}
      </Badge>
    );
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

  const renderChangeComparison = (req: GymStaffAttendanceRequest) => {
    const existing = req.existing_attendance;
    const isDelete = req.request_type === 'DELETE';
    const { scope, isAdd, label, isInAdd, isOutAdd } = analyzePunchRequest(req);
    const beforeIn = req.status === 'PENDING' ? existing?.check_in_time : (req.previous_check_in_time ?? null);
    const beforeOut = req.status === 'PENDING' ? existing?.check_out_time : (req.previous_check_out_time ?? null);
    const hasBeforeRecord = Boolean(beforeIn || beforeOut);

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 p-3 rounded-xl border border-border/80 bg-muted/20 my-2 text-xs">
        {/* Original / Current Record in System */}
        <div className="p-2.5 rounded-lg border border-border/60 bg-background/80 space-y-1.5 shadow-sm">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3 text-muted-foreground" />
              Original Punch (Before)
            </span>
            {hasBeforeRecord ? (
              <Badge variant="outline" className="text-[10px] py-0 px-1.5 h-4 bg-muted/50 font-semibold">
                Recorded
              </Badge>
            ) : (
              <Badge variant="outline" className="text-[10px] py-0 px-1.5 h-4 text-destructive border-destructive/20 font-semibold">
                No Record / Absent
              </Badge>
            )}
          </div>

          {hasBeforeRecord ? (
            <div className="space-y-1 text-xs text-foreground font-medium pt-0.5">
              {scope === 'IN_ONLY' ? (
                <div className="flex items-center gap-1">
                  <strong className="text-muted-foreground font-semibold">In:</strong>{" "}
                  {beforeIn ? (
                    <span className="font-semibold text-foreground">{beforeIn.slice(0, 5)}</span>
                  ) : (
                    <span className="text-destructive font-semibold italic text-[11px]">Not Checked In</span>
                  )}
                </div>
              ) : scope === 'OUT_ONLY' ? (
                <div className="flex items-center gap-1">
                  <strong className="text-muted-foreground font-semibold">Out:</strong>{" "}
                  {beforeOut ? (
                    <span className="font-semibold text-foreground">{beforeOut.slice(0, 5)}</span>
                  ) : (
                    <span className="text-amber-600 dark:text-amber-400 font-semibold italic text-[11px]">Not Checked Out</span>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex items-center gap-1">
                    <strong className="text-muted-foreground font-semibold">In:</strong>{" "}
                    {beforeIn ? (
                      <span className="font-semibold text-foreground">{beforeIn.slice(0, 5)}</span>
                    ) : (
                      <span className="text-destructive font-semibold italic text-[11px]">Not Checked In</span>
                    )}
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <strong className="text-muted-foreground font-semibold">Out:</strong>{" "}
                    {beforeOut ? (
                      <span className="font-semibold text-foreground">{beforeOut.slice(0, 5)}</span>
                    ) : (
                      <span className="text-amber-600 dark:text-amber-400 font-semibold italic text-[11px]">Not Checked Out</span>
                    )}
                  </span>
                </div>
              )}

              {req.status === 'PENDING' && existing?.duration && (
                <div className="text-[11px] text-muted-foreground">
                  Work Duration: <span className="font-semibold text-foreground">{existing.duration}</span>
                </div>
              )}
            </div>
          ) : (
            <p className="text-[11px] text-muted-foreground italic pt-0.5">
              {scope === 'IN_ONLY'
                ? "Not Checked In (No punch logged)."
                : scope === 'OUT_ONLY'
                ? "Not Checked Out (No punch logged)."
                : "Not Checked In and Not Checked Out (No punch logged)."}
            </p>
          )}
        </div>

        {/* Requested / New Shift to Apply */}
        <div className={cn(
          "p-2.5 rounded-lg border space-y-1.5 shadow-sm",
          isDelete
            ? "border-destructive/30 bg-destructive/5"
            : isAdd
            ? "border-emerald-500/30 bg-emerald-500/5"
            : "border-primary/30 bg-primary/5"
        )}>
          <div className="text-[10px] font-bold uppercase tracking-wider flex items-center justify-between">
            <span className={cn(
              "flex items-center gap-1",
              isDelete ? "text-destructive" : isAdd ? "text-emerald-600 dark:text-emerald-400" : "text-primary"
            )}>
              {isDelete ? <Trash2 className="h-3 w-3" /> : isAdd ? <PlusCircle className="h-3 w-3" /> : <Edit3 className="h-3 w-3" />}
              {req.status === 'PENDING' ? 'Requested Change (What will change)' : req.status === 'APPROVED' ? 'Approved Change' : 'Requested Change'}
            </span>
            <span className={cn(
              "text-[10px] font-bold uppercase px-1.5 py-0.2 rounded",
              isDelete
                ? "bg-destructive/15 text-destructive"
                : isAdd
                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                : "bg-primary/15 text-primary"
            )}>
              {isDelete ? "Delete Punch" : label}
            </span>
          </div>

          {isDelete ? (
            <p className="text-xs font-semibold text-destructive pt-0.5">
              This punch will be permanently deleted and calendar will update to absent.
            </p>
          ) : (
            <div className="space-y-1 text-xs font-medium pt-0.5">
              {scope === 'IN_ONLY' ? (
                <div className="flex items-center gap-1 text-foreground">
                  <strong className="text-muted-foreground font-semibold">New In:</strong>{" "}
                  {req.check_in_time ? (
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {req.check_in_time.slice(0, 5)}
                    </span>
                  ) : (
                    <span className="text-muted-foreground italic text-[11px]">Not Checked In</span>
                  )}
                </div>
              ) : scope === 'OUT_ONLY' ? (
                <div className="flex items-center gap-1 text-foreground">
                  <strong className="text-muted-foreground font-semibold">New Out:</strong>{" "}
                  {req.check_out_time ? (
                    <span className="font-bold text-amber-600 dark:text-amber-400">
                      {req.check_out_time.slice(0, 5)}
                    </span>
                  ) : (
                    <span className="text-muted-foreground italic text-[11px]">Not Checked Out</span>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2 text-foreground">
                  <span className="flex items-center gap-1">
                    <strong className="text-muted-foreground font-semibold">New In:</strong>{" "}
                    {req.check_in_time ? (
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        {req.check_in_time.slice(0, 5)}
                      </span>
                    ) : (
                      <span className="text-muted-foreground italic text-[11px]">Not Checked In</span>
                    )}
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <strong className="text-muted-foreground font-semibold">New Out:</strong>{" "}
                    {req.check_out_time ? (
                      <span className="font-bold text-amber-600 dark:text-amber-400">
                        {req.check_out_time.slice(0, 5)}
                      </span>
                    ) : (
                      <span className="text-muted-foreground italic text-[11px]">Not Checked Out</span>
                    )}
                  </span>
                </div>
              )}

              <div className="text-[11px] text-muted-foreground">
                {scope === 'IN_ONLY'
                  ? (isInAdd ? "Adds missing check-in punch. Check-out punch remains unchanged." : "Updates check-in punch. Check-out punch remains unchanged.")
                  : scope === 'OUT_ONLY'
                  ? (isOutAdd ? "Adds missing check-out punch. Check-in punch remains unchanged." : "Updates check-out punch. Check-in punch remains unchanged.")
                  : (isAdd ? "Adds attendance punches and calculates payroll shift hours." : "Will update timestamps and recalculate payroll shift hours.")}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <Card className="border border-border bg-card/40 backdrop-blur-xl">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4">
        <div>
          <CardTitle className="text-lg font-bold flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-primary" />
            Trainer & Staff Regularization Requests
          </CardTitle>
          <CardDescription className="text-xs">
            Review punch correction, missed shift, and attendance edit requests from gym staff and trainers
          </CardDescription>
        </div>

        <div className="flex items-center gap-2.5">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[140px] h-8 text-xs">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="PENDING" className="text-xs font-medium">Pending Review</SelectItem>
              <SelectItem value="APPROVED" className="text-xs font-medium">Approved</SelectItem>
              <SelectItem value="REJECTED" className="text-xs font-medium">Rejected</SelectItem>
              <SelectItem value="ALL" className="text-xs font-medium">All Requests</SelectItem>
            </SelectContent>
          </Select>

          <Button
            variant="outline"
            size="sm"
            onClick={fetchRequests}
            className="h-8 px-2.5 text-xs gap-1"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center text-xs text-muted-foreground gap-2">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            Loading attendance requests...
          </div>
        ) : requests.length === 0 ? (
          <div className="py-16 text-center text-muted-foreground space-y-2">
            <CalendarClock className="h-10 w-10 mx-auto text-muted-foreground/30" />
            <p className="text-sm font-semibold text-foreground">No Requests Found</p>
            <p className="text-xs max-w-sm mx-auto">
              There are currently no {statusFilter !== 'ALL' ? statusFilter.toLowerCase() : ''} regularization requests from gym trainers or staff.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {requests.map((req) => (
              <div
                key={req.id}
                className="p-4 rounded-xl border border-border bg-card/60 hover:bg-muted/30 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-foreground flex items-center gap-1.5">
                      <User className="h-4 w-4 text-primary" />
                      {req.staff?.full_name || "Staff Member"}
                    </span>
                    {req.staff?.gym_roles?.name && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
                        {req.staff.gym_roles.name}
                      </span>
                    )}
                    {getTypeBadge(req)}
                    {getStatusBadge(req.status)}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1 text-foreground font-semibold">
                      <Calendar className="h-3.5 w-3.5 text-primary" />
                      Date: {req.attendance_date}
                    </span>
                    <span className="text-[11px] text-muted-foreground/70">
                      Requested on: {format(new Date(req.created_at), "dd MMM yyyy, hh:mm a")}
                    </span>
                  </div>

                  {/* VISUAL BEFORE VS AFTER COMPARISON */}
                  {renderChangeComparison(req)}

                  <p className="text-xs text-foreground bg-muted/40 p-2.5 rounded-lg border border-border/50 mt-1">
                    <span className="font-semibold text-muted-foreground">Reason: </span>
                    {req.reason}
                  </p>

                  {req.reviewer_note && (
                    <p className="text-xs text-primary/90 bg-primary/5 p-2 rounded border border-primary/20">
                      <span className="font-semibold">Reviewer Note: </span>
                      {req.reviewer_note}
                    </p>
                  )}
                </div>

                {req.status === 'PENDING' && canReviewRequests && (
                  <div className="flex items-center sm:flex-col gap-2 shrink-0">
                    <Button
                      size="sm"
                      onClick={() => handleOpenReview(req, 'APPROVE')}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs h-8 gap-1 w-full"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Accept
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleOpenReview(req, 'REJECT')}
                      className="border-destructive/30 text-destructive hover:bg-destructive/10 font-semibold text-xs h-8 gap-1 w-full"
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>

      {/* Review Dialog */}
      <Dialog open={reviewModalOpen} onOpenChange={setReviewModalOpen}>
        <DialogContent className="sm:max-w-[460px] p-5">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              {reviewAction === 'APPROVE' ? (
                <>
                  <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                  Approve Attendance Request
                </>
              ) : (
                <>
                  <XCircle className="h-5 w-5 text-destructive" />
                  Reject Attendance Request
                </>
              )}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {reviewAction === 'APPROVE'
                ? `Approving this will instantly update ${selectedRequest?.staff?.full_name}'s attendance on ${selectedRequest?.attendance_date} and recalculate payroll.`
                : `Rejecting this will keep ${selectedRequest?.staff?.full_name}'s existing attendance records unchanged.`}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Note / Remarks (Optional)</Label>
              <Textarea
                placeholder={reviewAction === 'APPROVE' ? "e.g. Approved as per manager confirmation..." : "e.g. Reason not valid / unverified..."}
                value={reviewerNote}
                onChange={(e) => setReviewerNote(e.target.value)}
                className="text-xs min-h-[70px] resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setReviewModalOpen(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={processing}
                onClick={handleConfirmReview}
                className={
                  reviewAction === 'APPROVE'
                    ? "bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    : "bg-destructive hover:bg-destructive/90 text-destructive-foreground text-xs font-semibold"
                }
              >
                {processing && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}
                Confirm {reviewAction === 'APPROVE' ? 'Approval' : 'Rejection'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
