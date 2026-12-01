import { useState, useEffect } from "react";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, isToday } from "date-fns";
import { Calendar as CalendarIcon, Save, ChevronLeft, ChevronRight, Loader2, Clock, Trash2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useGym } from "@/hooks/useGym";
import { staffService } from "@/services/staffService";
import { GymStaff, GymStaffAttendance } from "@/types/gym";
import { useToast } from "@/components/ui/use-toast";
import { usePermissions } from "@/contexts/PermissionsContext";

const STATUS_COLORS: Record<string, string> = {
    PRESENT: "bg-green-100 text-green-700 border-green-200 hover:bg-green-200",
    Present: "bg-green-100 text-green-700 border-green-200 hover:bg-green-200",
    ABSENT: "bg-red-100 text-red-700 border-red-200 hover:bg-red-200",
    HALF_DAY: "bg-yellow-100 text-yellow-700 border-yellow-200 hover:bg-yellow-200",
    LEAVE: "bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-200",
};

export function AttendanceView() {
    const { gymId } = useGym();
    const { toast } = useToast();
    const { hasPermission } = usePermissions();
    const [currentMonth, setCurrentMonth] = useState<Date>(new Date());
    const [staff, setStaff] = useState<GymStaff[]>([]);
    const [selectedStaffId, setSelectedStaffId] = useState<string>("");
    const [attendanceData, setAttendanceData] = useState<GymStaffAttendance[]>([]);
    const [loading, setLoading] = useState(false);

    // Dialog state for marking attendance
    const [dialogOpen, setDialogOpen] = useState(false);
    const [selectedDate, setSelectedDate] = useState<Date | null>(null);
    const [editRecord, setEditRecord] = useState<Partial<GymStaffAttendance>>({
        status: 'PRESENT',
        remarks: ''
    });

    useEffect(() => {
        if (gymId) {
            loadStaff();
        }
    }, [gymId]);

    useEffect(() => {
        if (gymId && selectedStaffId) {
            loadAttendance();
        } else {
            setAttendanceData([]);
        }
    }, [gymId, selectedStaffId, currentMonth]);

    const loadStaff = async () => {
        if (!gymId) return;
        try {
            const data = await staffService.getStaff(gymId);
            setStaff(data);
            if (data.length > 0 && !selectedStaffId) {
                // Optionally select the first staff member
                // setSelectedStaffId(data[0].id.toString());
            }
        } catch (error) {
            console.error("Error loading staff:", error);
        }
    };

    const loadAttendance = async () => {
        if (!gymId || !selectedStaffId) return;
        setLoading(true);
        try {
            const start = format(startOfMonth(currentMonth), 'yyyy-MM-dd');
            const end = format(endOfMonth(currentMonth), 'yyyy-MM-dd');

            const data = await staffService.getAttendance(
                gymId,
                undefined,
                parseInt(selectedStaffId),
                start,
                end
            );
            setAttendanceData(data);
        } catch (error) {
            console.error("Error loading attendance:", error);
            toast({ title: "Error", description: "Failed to load attendance records.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    const daysInMonth = eachDayOfInterval({
        start: startOfMonth(currentMonth),
        end: endOfMonth(currentMonth)
    });

    // Padding days for grid alignment
    const startDay = startOfMonth(currentMonth).getDay(); // 0 = Sunday
    const emptyDays = Array(startDay).fill(null);

    const handleDateClick = (date: Date) => {
        if (!hasPermission('mark_attendance')) {
            toast({
                title: "Permission Denied",
                description: "You don't have permission to mark attendance.",
                variant: "destructive"
            });
            return;
        }

        if (!selectedStaffId) {
            toast({ title: "Select Staff", description: "Please select a staff member first.", variant: "destructive" });
            return;
        }

        const member = staff.find(s => s.id.toString() === selectedStaffId);
        const dateStr = format(date, 'yyyy-MM-dd');

        if (member?.join_date && dateStr < member.join_date) {
            toast({
                title: "Invalid Date",
                description: `Cannot mark attendance before join date (${format(new Date(member.join_date), 'PPP')}).`,
                variant: "destructive"
            });
            return;
        }

        const existing = attendanceData.find(r => r.attendance_date === dateStr);

        setSelectedDate(date);
        setEditRecord(existing ? { ...existing } : {
            status: 'PRESENT',
            remarks: '',
            attendance_date: dateStr,
            staff_id: parseInt(selectedStaffId),
            gym_id: gymId
        });
        setDialogOpen(true);
    };

    const handleSave = async () => {
        if (!gymId || !selectedStaffId || !selectedDate) return;

        const isAbsent = editRecord.status === 'ABSENT';

        if (!isAbsent && (!editRecord.check_in_time || !editRecord.check_out_time)) {
            toast({
                title: "Punch Times Required",
                description: "Please enter both Check-In and Check-Out times for Present / Half Day, or mark as Absent.",
                variant: "destructive"
            });
            return;
        }

        try {
            const inTime = !isAbsent && editRecord.check_in_time ? `${editRecord.check_in_time.slice(0, 5)}:00` : null;
            const outTime = !isAbsent && editRecord.check_out_time ? `${editRecord.check_out_time.slice(0, 5)}:00` : null;

            let durationStr: string | null = null;
            if (inTime && outTime) {
                const [inH, inM] = inTime.split(':').map(Number);
                const [outH, outM] = outTime.split(':').map(Number);
                let diffMins = (outH * 60 + outM) - (inH * 60 + inM);
                if (diffMins < 0) diffMins += 24 * 60;
                const hrs = Math.floor(diffMins / 60);
                const mins = diffMins % 60;
                durationStr = `${hrs}h ${mins}m`;
            }

            await staffService.markAttendance({
                ...editRecord,
                attendance_date: format(selectedDate, 'yyyy-MM-dd'),
                check_in_time: inTime || undefined,
                check_out_time: outTime || undefined,
                duration: durationStr || undefined,
                staff_id: parseInt(selectedStaffId),
                gym_id: gymId
            });
            toast({ title: "Saved", description: "Attendance updated successfully." });
            setDialogOpen(false);
            loadAttendance();
        } catch (error: any) {
            console.error(error);
            toast({ title: "Error", description: error.message || "Failed to save attendance.", variant: "destructive" });
        }
    };

    const handleDelete = async () => {
        if (!gymId || !selectedStaffId || !selectedDate) return;

        try {
            await staffService.deleteAttendance(
                editRecord.id,
                parseInt(selectedStaffId),
                format(selectedDate, 'yyyy-MM-dd')
            );
            toast({ title: "Deleted", description: "Attendance punch removed." });
            setDialogOpen(false);
            loadAttendance();
        } catch (error: any) {
            console.error(error);
            toast({ title: "Error", description: error.message || "Failed to delete attendance.", variant: "destructive" });
        }
    };

    const nextMonth = () => setCurrentMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
    const prevMonth = () => setCurrentMonth(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 w-full">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full">
                    <Select value={selectedStaffId} onValueChange={setSelectedStaffId}>
                        <SelectTrigger className="w-full sm:w-[250px]">
                            <SelectValue placeholder="Select Staff Member" />
                        </SelectTrigger>
                        <SelectContent>
                            {staff.map(s => (
                                <SelectItem key={s.id} value={s.id.toString()}>{s.full_name}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    <div className="flex items-center justify-between sm:justify-start gap-2 border rounded-md p-1 w-full sm:w-auto">
                        <Button variant="ghost" size="icon" onClick={prevMonth}>
                            <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <span className="font-medium min-w-[120px] text-center">
                            {format(currentMonth, 'MMMM yyyy')}
                        </span>
                        <Button variant="ghost" size="icon" onClick={nextMonth}>
                            <ChevronRight className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
            </div>

            {!selectedStaffId ? (
                <div className="text-center py-12 text-muted-foreground border-2 border-dashed rounded-lg">
                    Select a staff member to view and manage attendance.
                </div>
            ) : loading ? (
                <div className="flex h-[30vh] items-center justify-center">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
            ) : (
                <div className="grid grid-cols-7 gap-2">
                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                        <div key={day} className="text-center font-medium text-muted-foreground text-sm py-2">
                            {day}
                        </div>
                    ))}

                    {emptyDays.map((_, i) => (
                        <div key={`empty-${i}`} className="h-16 sm:h-24 lg:h-32 bg-muted/20 rounded-md" />
                    ))}

                    {daysInMonth.map(date => {
                        const dateStr = format(date, 'yyyy-MM-dd');
                        const record = attendanceData.find(r => r.attendance_date === dateStr);
                        const isTodayDate = isToday(date);

                        // Check validation for visual feedback
                        const member = staff.find(s => s.id.toString() === selectedStaffId);
                        const isBeforeJoinDate = member?.join_date && dateStr < member.join_date;

                        return (
                            <div
                                key={dateStr}
                                onClick={() => handleDateClick(date)}
                                className={cn(
                                    "min-h-[75px] sm:h-28 lg:h-32 border rounded-lg p-1.5 lg:p-2 flex flex-col justify-between transition-all select-none",
                                    isBeforeJoinDate
                                        ? "opacity-40 cursor-not-allowed bg-muted/50"
                                        : "cursor-pointer hover:shadow-md hover:border-primary/50",
                                    isTodayDate && "ring-2 ring-primary ring-offset-2",
                                    !isBeforeJoinDate && record ? STATUS_COLORS[record.status] : (!isBeforeJoinDate && "bg-card hover:bg-accent/40")
                                )}
                            >
                                <div className="flex items-center justify-between">
                                    <span className={cn(
                                        "text-xs lg:text-sm font-semibold h-5 w-5 lg:h-6 lg:w-6 flex items-center justify-center rounded-full",
                                        isTodayDate && "bg-primary text-primary-foreground font-bold"
                                    )}>
                                        {date.getDate()}
                                    </span>
                                    {record && (
                                        <span className="text-[10px] font-bold uppercase tracking-wider hidden sm:inline-block px-1.5 py-0.2 rounded bg-black/5 dark:bg-white/10">
                                            {record.status.replace('_', ' ')}
                                        </span>
                                    )}
                                </div>

                                {record && !isBeforeJoinDate ? (
                                    <div className="space-y-1 mt-auto">
                                        <div className="font-bold block sm:hidden text-center text-[10px]">
                                            {record.status.replace('_', ' ')}
                                        </div>

                                        {(record.status === 'PRESENT' || record.status === 'Present' || record.status === 'HALF_DAY' || record.check_in_time || record.check_out_time) && (
                                            <div className="bg-background/80 dark:bg-background/60 backdrop-blur-sm p-1 rounded border border-border/50 text-[10px] lg:text-[11px] leading-tight space-y-0.5">
                                                <div className="flex items-center gap-1 font-semibold truncate">
                                                    <Clock className="h-2.5 w-2.5 shrink-0 text-emerald-500" />
                                                    <span className="text-muted-foreground font-medium">In:</span>
                                                    {record.check_in_time ? (
                                                        <span className="text-emerald-700 dark:text-emerald-300 font-bold">{record.check_in_time.slice(0, 5)}</span>
                                                    ) : (
                                                        <span className="text-destructive font-medium italic text-[10px]">Not Checked In</span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-1 font-semibold truncate">
                                                    <Clock className="h-2.5 w-2.5 shrink-0 text-amber-500" />
                                                    <span className="text-muted-foreground font-medium">Out:</span>
                                                    {record.check_out_time ? (
                                                        <span className="text-amber-700 dark:text-amber-300 font-bold">{record.check_out_time.slice(0, 5)}</span>
                                                    ) : (
                                                        <span className="text-amber-600 dark:text-amber-400 font-medium italic text-[10px]">Not Checked Out</span>
                                                    )}
                                                </div>
                                                {record.duration && (
                                                    <div className="text-[9px] text-muted-foreground font-medium truncate pt-0.5 border-t border-border/30">
                                                        ⏱ {record.duration}
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {record.remarks && (
                                            <div className="hidden lg:block truncate opacity-80 text-[10px] italic" title={record.remarks}>
                                                {record.remarks}
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    !isBeforeJoinDate && (
                                        <div className="text-[10px] text-muted-foreground/60 opacity-0 hover:opacity-100 transition-opacity self-center mt-auto hidden lg:flex items-center gap-1">
                                            <Plus className="h-3 w-3" /> Mark
                                        </div>
                                    )
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className="sm:max-w-[460px]">
                    <DialogHeader>
                        <DialogTitle className="text-base font-bold flex items-center justify-between">
                            <span>{editRecord.id ? "Edit Punch / Attendance" : "Mark Attendance"} - {selectedDate && format(selectedDate, 'PPP')}</span>
                        </DialogTitle>
                    </DialogHeader>

                    <div className="grid gap-4 py-3">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold">Attendance Status</Label>
                            <Select
                                value={editRecord.status === 'LEAVE' ? 'ABSENT' : editRecord.status}
                                onValueChange={(val: any) => setEditRecord({
                                    ...editRecord,
                                    status: val,
                                    ...(val === 'ABSENT' ? { check_in_time: undefined, check_out_time: undefined, duration: undefined } : {})
                                })}
                            >
                                <SelectTrigger className="h-9 text-xs">
                                    <SelectValue placeholder="Select status" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="PRESENT">Present (With Punch Times)</SelectItem>
                                    <SelectItem value="HALF_DAY">Half Day (With Punch Times)</SelectItem>
                                    <SelectItem value="ABSENT">Absent</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        {editRecord.status !== 'ABSENT' && (
                            <div className="grid grid-cols-2 gap-3 p-3 rounded-lg border border-border bg-muted/20">
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-semibold flex items-center gap-1">
                                        <Clock className="h-3.5 w-3.5 text-emerald-500" />
                                        Check-In Time *
                                    </Label>
                                    <Input
                                        type="time"
                                        value={editRecord.check_in_time ? editRecord.check_in_time.slice(0, 5) : ''}
                                        onChange={(e) => setEditRecord({ ...editRecord, check_in_time: e.target.value })}
                                        className="h-9 text-xs bg-background"
                                        required
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <Label className="text-xs font-semibold flex items-center gap-1">
                                        <Clock className="h-3.5 w-3.5 text-amber-500" />
                                        Check-Out Time *
                                    </Label>
                                    <Input
                                        type="time"
                                        value={editRecord.check_out_time ? editRecord.check_out_time.slice(0, 5) : ''}
                                        onChange={(e) => setEditRecord({ ...editRecord, check_out_time: e.target.value })}
                                        className="h-9 text-xs bg-background"
                                        required
                                    />
                                </div>
                            </div>
                        )}

                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold">Remarks (Optional)</Label>
                            <Input
                                value={editRecord.remarks || ''}
                                onChange={(e) => setEditRecord({ ...editRecord, remarks: e.target.value })}
                                placeholder="Optional remarks..."
                                className="h-9 text-xs"
                            />
                        </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-border">
                        {editRecord.id ? (
                            <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                onClick={handleDelete}
                                className="text-xs gap-1.5 h-9"
                            >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete Punch
                            </Button>
                        ) : <div />}

                        <div className="flex items-center gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                className="text-xs h-9"
                                onClick={() => setDialogOpen(false)}
                            >
                                Cancel
                            </Button>
                            <Button
                                size="sm"
                                onClick={handleSave}
                                className="gradient-primary text-xs font-semibold h-9"
                            >
                                Save Attendance
                            </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
