import { useState, useEffect } from "react";
import { format } from "date-fns";
import { DollarSign, Save, FileText, AlertCircle, RefreshCw, Loader2, Clock } from "lucide-react";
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
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useGym } from "@/hooks/useGym";
import { staffService } from "@/services/staffService";
import { GymStaff, GymStaffPayroll } from "@/types/gym";
import { useToast } from "@/components/ui/use-toast";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Card, CardContent } from "@/components/ui/card";
import { usePermissions } from "@/contexts/PermissionsContext";

interface HourlyPayrollStats {
    present: number;
    absent: number;
    halfDay: number;
    leave: number;
    totalWorkedMinutes: number;
    totalWorkedHours: number;
    formattedWorkedHours: string;
    expectedMonthlyHours: number;
    hourlyRate: number;
    shiftHours: number;
    missingCheckOutCount: number;
    earnedSalary: number;
    deductions: number;
}

function getWorkingDaysInMonth(year: number, month: number): number {
    const totalDaysInMonth = new Date(year, month, 0).getDate();
    let workingDays = 0;
    for (let d = 1; d <= totalDaysInMonth; d++) {
        const date = new Date(year, month - 1, d);
        if (date.getDay() !== 0) workingDays++;
    }
    return workingDays;
}

function computePunchMinutes(checkIn?: string | null, checkOut?: string | null): number {
    if (!checkIn || !checkOut) return 0;
    const [inH, inM] = checkIn.split(':').map(Number);
    const [outH, outM] = checkOut.split(':').map(Number);
    if (isNaN(inH) || isNaN(inM) || isNaN(outH) || isNaN(outM)) return 0;
    let diffMins = (outH * 60 + outM) - (inH * 60 + inM);
    if (diffMins < 0) diffMins += 24 * 60;
    return diffMins;
}

function computeHourlyPayrollStats(
    attendance: { status?: string; check_in_time?: string | null; check_out_time?: string | null }[],
    baseSalary: number,
    dailyShiftHours: number,
    workingDaysInMonth: number
): HourlyPayrollStats {
    let present = 0;
    let absent = 0;
    let halfDay = 0;
    let leave = 0;
    let totalWorkedMinutes = 0;
    let missingCheckOutCount = 0;

    attendance.forEach(record => {
        const statusUpper = (record.status || '').toUpperCase();
        if (statusUpper === 'PRESENT') present++;
        else if (statusUpper === 'ABSENT') absent++;
        else if (statusUpper === 'HALF_DAY') halfDay++;
        else if (statusUpper === 'LEAVE') leave++;

        if (statusUpper === 'ABSENT' || statusUpper === 'LEAVE') {
            return;
        }

        if (record.check_in_time && record.check_out_time) {
            totalWorkedMinutes += computePunchMinutes(record.check_in_time, record.check_out_time);
        } else if (record.check_in_time && !record.check_out_time) {
            missingCheckOutCount++;
        }
    });

    const shiftHours = dailyShiftHours > 0 ? dailyShiftHours : 8;
    const perDaySalary = workingDaysInMonth > 0 ? (baseSalary / workingDaysInMonth) : 0;
    const hourlyRate = shiftHours > 0 ? (perDaySalary / shiftHours) : 0;
    const totalWorkedHours = totalWorkedMinutes / 60;
    const expectedMonthlyHours = workingDaysInMonth * shiftHours;

    // Cap earned salary at base monthly salary; manual overtime can still be added separately
    const rawEarned = Math.round(totalWorkedHours * hourlyRate);
    const earnedSalary = Math.min(baseSalary, rawEarned);
    const deductions = Math.max(0, baseSalary - earnedSalary);

    const hrs = Math.floor(totalWorkedMinutes / 60);
    const mins = totalWorkedMinutes % 60;
    const formattedWorkedHours = `${hrs}h ${mins}m`;

    return {
        present,
        absent,
        halfDay,
        leave,
        totalWorkedMinutes,
        totalWorkedHours,
        formattedWorkedHours,
        expectedMonthlyHours,
        hourlyRate,
        shiftHours,
        missingCheckOutCount,
        earnedSalary,
        deductions,
    };
}

export function PayrollView() {
    const { gymId } = useGym();
    const { toast } = useToast();
    const { hasPermission } = usePermissions();

    const [month, setMonth] = useState<number>(new Date().getMonth() + 1);
    const [year, setYear] = useState<number>(new Date().getFullYear());

    const [staff, setStaff] = useState<GymStaff[]>([]);
    const [payrollMap, setPayrollMap] = useState<Record<number, GymStaffPayroll>>({});
    const [calculatedNetSalaries, setCalculatedNetSalaries] = useState<Record<number, number>>({});
    const [liveStatsMap, setLiveStatsMap] = useState<Record<number, HourlyPayrollStats>>({});
    const [loading, setLoading] = useState(true);

    // Edit/Create Dialog State
    const [selectedStaffId, setSelectedStaffId] = useState<number | null>(null);
    const [editPayroll, setEditPayroll] = useState<Partial<GymStaffPayroll>>({});
    const [breakdown, setBreakdown] = useState<HourlyPayrollStats>({
        present: 0,
        absent: 0,
        halfDay: 0,
        leave: 0,
        totalWorkedMinutes: 0,
        totalWorkedHours: 0,
        formattedWorkedHours: "0h 0m",
        expectedMonthlyHours: 0,
        hourlyRate: 0,
        shiftHours: 8,
        missingCheckOutCount: 0,
        earnedSalary: 0,
        deductions: 0,
    });
    const [dialogOpen, setDialogOpen] = useState(false);

    useEffect(() => {
        if (gymId) {
            loadData();
        }
    }, [gymId, month, year]);

    const loadData = async () => {
        if (!gymId) return;
        setLoading(true);
        try {
            const start = format(new Date(year, month - 1, 1), 'yyyy-MM-dd');
            const end = format(new Date(year, month, 0), 'yyyy-MM-dd');

            const [staffData, payrollData, attendanceData] = await Promise.all([
                staffService.getStaff(gymId),
                staffService.getPayroll(gymId, month, year),
                staffService.getAttendance(gymId, undefined, undefined, start, end)
            ]);

            setStaff(staffData);

            const map: Record<number, GymStaffPayroll> = {};
            payrollData.forEach(record => {
                map[record.staff_id] = record;
            });
            setPayrollMap(map);

            // Calculate live hourly salaries
            const calculated: Record<number, number> = {};
            const statsByStaff: Record<number, HourlyPayrollStats> = {};
            const workingDaysInMonth = getWorkingDaysInMonth(year, month);

            staffData.forEach(member => {
                const memberAttendance = attendanceData.filter(a => a.staff_id === member.id);
                const existingRecord = map[member.id];
                const baseSalary = existingRecord ? existingRecord.base_salary : (member.salary || 0);
                const shiftHours = member.daily_shift_hours || 8;

                const stats = computeHourlyPayrollStats(memberAttendance, baseSalary, shiftHours, workingDaysInMonth);
                statsByStaff[member.id] = stats;

                const overtime = existingRecord ? (existingRecord.overtime_amount || 0) : 0;
                calculated[member.id] = stats.earnedSalary + overtime;
            });

            setLiveStatsMap(statsByStaff);
            setCalculatedNetSalaries(calculated);

        } catch (error) {
            console.error("Error loading payroll data:", error);
            toast({
                title: "Error",
                description: "Failed to load payroll data",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    const handleOpenPayroll = async (staffId: number) => {
        if (!hasPermission('add_payroll') && !hasPermission('edit_payroll')) {
            toast({ 
                title: "Permission Denied", 
                description: "You don't have permission to manage payroll.", 
                variant: "destructive" 
            });
            return;
        }

        const existing = payrollMap[staffId];
        const staffMember = staff.find(s => s.id === staffId);
        const baseSalary = existing ? existing.base_salary : (staffMember?.salary || 0);
        const shiftHours = staffMember?.daily_shift_hours || 8;
        const workingDaysInMonth = getWorkingDaysInMonth(year, month);

        // ALWAYS fetch attendance to calculate breakdown stats live
        const start = format(new Date(year, month - 1, 1), 'yyyy-MM-dd');
        const end = format(new Date(year, month, 0), 'yyyy-MM-dd');

        let attendance: Awaited<ReturnType<typeof staffService.getAttendance>> = [];
        try {
            attendance = await staffService.getAttendance(gymId!, undefined, staffId, start, end);
        } catch (err) {
            console.error("Error fetching attendance for payroll", err);
        }

        const stats = computeHourlyPayrollStats(attendance, baseSalary, shiftHours, workingDaysInMonth);
        setBreakdown(stats);

        const totalAttendanceRecords = attendance.length;
        const effectivePresentDays = stats.present + (stats.halfDay * 0.5);
        const earnedSalary = stats.earnedSalary;
        const calculatedDeductions = stats.deductions;

        let initialData: Partial<GymStaffPayroll> = {};

        if (existing) {
            const existingOvertime = existing.overtime_amount || 0;

            initialData = {
                ...existing,
                base_salary: baseSalary,
                total_working_days: totalAttendanceRecords,
                present_days: Math.ceil(effectivePresentDays),
                absent_days: stats.absent,
                deductions: calculatedDeductions,
                net_salary: earnedSalary + existingOvertime,
            };
        } else {
            initialData = {
                staff_id: staffId,
                gym_id: gymId!,
                payroll_month: month,
                payroll_year: year,
                base_salary: baseSalary,
                total_working_days: totalAttendanceRecords,
                present_days: Math.ceil(effectivePresentDays),
                absent_days: stats.absent,
                overtime_amount: 0,
                deductions: calculatedDeductions,
                net_salary: earnedSalary,
                payment_status: 'PENDING'
            };
        }

        setEditPayroll(initialData);
        setSelectedStaffId(staffId);
        setDialogOpen(true);
    };

    const calculateNetSalary = (currentData: Partial<GymStaffPayroll>) => {
        const base = Number(currentData.base_salary) || 0;
        const ot = Number(currentData.overtime_amount) || 0;
        const ded = Number(currentData.deductions) || 0;
        return base + ot - ded;
    };

    const handleSave = async () => {
        if (!editPayroll.staff_id) return;

        try {
            const payload = {
                ...editPayroll,
                net_salary: calculateNetSalary(editPayroll)
            };

            await staffService.createPayroll(payload);

            toast({ title: "Success", description: "Payroll saved." });
            setDialogOpen(false);
            loadData();
        } catch (error) {
            console.error(error);
            toast({ title: "Error", description: "Failed to save payroll.", variant: "destructive" });
        }
    };

    if (loading) {
        return (
            <div className="flex h-[30vh] items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-row gap-3 items-center w-full">
                <Select value={month.toString()} onValueChange={(v) => setMonth(Number(v))}>
                    <SelectTrigger className="w-full sm:w-[150px]">
                        <SelectValue placeholder="Month" />
                    </SelectTrigger>
                    <SelectContent>
                        {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                            <SelectItem key={m} value={m.toString()}>{format(new Date(2024, m - 1, 1), 'MMMM')}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                <Select value={year.toString()} onValueChange={(v) => setYear(Number(v))}>
                    <SelectTrigger className="w-full sm:w-[100px]">
                        <SelectValue placeholder="Year" />
                    </SelectTrigger>
                    <SelectContent>
                        {Array.from(
                            { length: Math.max(2, new Date().getFullYear() - 2026 + 2) },
                            (_, i) => 2026 + i
                        ).map(y => (
                            <SelectItem key={y} value={y.toString()}>{y}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            <Card>
                <CardContent className="p-0">
                    {/* Desktop Table View */}
                    <div className="hidden md:block overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow className="bg-muted">
                                    <TableHead className="whitespace-nowrap">Staff Name</TableHead>
                                    <TableHead className="whitespace-nowrap">Base Salary / Rate</TableHead>
                                    <TableHead className="whitespace-nowrap">Worked Hours</TableHead>
                                    <TableHead className="whitespace-nowrap">Net Salary</TableHead>
                                    <TableHead className="whitespace-nowrap">Status</TableHead>
                                    <TableHead className="text-right whitespace-nowrap">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {staff.length === 0 && !loading ? (
                                    <TableRow>
                                        <TableCell colSpan={6} className="text-center py-10 text-muted-foreground">
                                            No staff members found for payroll.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    staff.map((member) => {
                                    const record = payrollMap[member.id];
                                    const stats = liveStatsMap[member.id];
                                    return (
                                        <TableRow key={member.id}>
                                            <TableCell className="font-medium whitespace-nowrap">{member.full_name}</TableCell>
                                            <TableCell className="whitespace-nowrap">
                                                <div>₹{record ? record.base_salary : (member.salary || 0)}</div>
                                                {stats && (
                                                    <div className="text-[11px] text-muted-foreground">
                                                        ₹{stats.hourlyRate.toFixed(2)}/hr • {stats.shiftHours}h/day
                                                    </div>
                                                )}
                                            </TableCell>
                                            <TableCell className="whitespace-nowrap">
                                                {stats ? (
                                                    <div>
                                                        <div className="font-medium">
                                                            {stats.formattedWorkedHours} / {stats.expectedMonthlyHours}h
                                                        </div>
                                                        <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                                                            <span>{stats.present} present day{stats.present !== 1 ? 's' : ''}</span>
                                                            {stats.missingCheckOutCount > 0 && (
                                                                <span className="text-amber-600 dark:text-amber-400 font-medium">
                                                                    • {stats.missingCheckOutCount} missing out
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                ) : (
                                                    record ? `${record.present_days} / ${record.total_working_days}` : '-'
                                                )}
                                            </TableCell>
                                            <TableCell className="whitespace-nowrap">
                                                <div className="flex items-center gap-2">
                                                    {record ? `₹${record.net_salary}` : '-'}
                                                    {record && calculatedNetSalaries[member.id] !== undefined && record.net_salary !== calculatedNetSalaries[member.id] && record.payment_status !== 'PAID' && (
                                                        <TooltipProvider>
                                                            <Tooltip>
                                                                <TooltipTrigger>
                                                                    <AlertCircle className="h-4 w-4 text-amber-500" />
                                                                </TooltipTrigger>
                                                                <TooltipContent>
                                                                    <p>Data updated! New calculated salary: ₹{calculatedNetSalaries[member.id]}</p>
                                                                    <p>Click "Manage" to update.</p>
                                                                </TooltipContent>
                                                            </Tooltip>
                                                        </TooltipProvider>
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell className="whitespace-nowrap">
                                                {record ? (
                                                    <span className={cn(
                                                        "px-2 py-1 rounded-full text-xs font-semibold whitespace-nowrap",
                                                        record.payment_status === 'PAID' ? "bg-green-100 text-green-800" : "bg-yellow-100 text-yellow-800"
                                                    )}>
                                                        {record.payment_status}
                                                    </span>
                                                ) : (
                                                    <span className="text-muted-foreground text-xs whitespace-nowrap">Not Generated</span>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-right whitespace-nowrap">
                                                {(hasPermission('add_payroll') || hasPermission('edit_payroll')) && (
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => handleOpenPayroll(member.id)}
                                                    >
                                                        <FileText className="h-4 w-4 mr-2" />
                                                        {record ? "Manage" : "Create"}
                                                    </Button>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    );
                                })
                                )}
                            </TableBody>
                        </Table>
                    </div>

                    {/* Mobile Cards View */}
                    <div className="block md:hidden p-3 space-y-3 bg-muted/20">
                        {staff.length === 0 && !loading ? (
                            <div className="text-center text-muted-foreground p-6 bg-card rounded-xl border border-border text-sm">
                                No staff members found.
                            </div>
                        ) : (
                            staff.map((member) => {
                                const record = payrollMap[member.id];
                                const stats = liveStatsMap[member.id];
                                return (
                                    <div key={member.id} className="rounded-xl border border-border bg-card p-4 space-y-3 shadow-sm hover:border-primary/30 transition-all">
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <h4 className="font-semibold text-foreground text-sm">{member.full_name}</h4>
                                                <p className="text-xs text-muted-foreground mt-0.5">
                                                    Base: ₹{record ? record.base_salary : (member.salary || 0)}
                                                    {stats ? ` • ₹${stats.hourlyRate.toFixed(2)}/hr (${stats.shiftHours}h/day)` : ''}
                                                </p>
                                            </div>
                                            {record ? (
                                                <span className={cn(
                                                    "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase",
                                                    record.payment_status === 'PAID' ? "bg-green-100 text-green-800" : "bg-yellow-100 text-yellow-800"
                                                )}>
                                                    {record.payment_status}
                                                </span>
                                            ) : (
                                                <span className="text-muted-foreground text-[10px] font-semibold bg-muted px-2 py-0.5 rounded">Not Generated</span>
                                            )}
                                        </div>

                                        <div className="grid grid-cols-2 gap-2 text-xs bg-muted/40 p-2.5 rounded-lg">
                                            <div>
                                                <span className="text-[10px] uppercase font-semibold text-muted-foreground/70 block">Worked Hours</span>
                                                <span className="font-medium text-foreground mt-0.5 block">
                                                    {stats ? `${stats.formattedWorkedHours} / ${stats.expectedMonthlyHours}h` : (record ? `${record.present_days} / ${record.total_working_days} Days` : '-')}
                                                </span>
                                                {stats && stats.missingCheckOutCount > 0 && (
                                                    <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium block">
                                                        {stats.missingCheckOutCount} missing check-out
                                                    </span>
                                                )}
                                            </div>
                                            <div>
                                                <span className="text-[10px] uppercase font-semibold text-muted-foreground/70 block">Net Salary</span>
                                                <div className="flex items-center gap-1.5 font-semibold text-emerald-600 mt-0.5">
                                                    {record ? `₹${record.net_salary}` : '-'}
                                                    {record && calculatedNetSalaries[member.id] !== undefined && record.net_salary !== calculatedNetSalaries[member.id] && record.payment_status !== 'PAID' && (
                                                        <AlertCircle className="h-3.5 w-3.5 text-amber-500 shrink-0" title={`Data updated! New calculated: ₹${calculatedNetSalaries[member.id]}`} />
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {(hasPermission('add_payroll') || hasPermission('edit_payroll')) && (
                                            <div className="flex justify-start pt-1 border-t border-border/40">
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="h-8 text-xs gap-1.5"
                                                    onClick={() => handleOpenPayroll(member.id)}
                                                >
                                                    <FileText className="h-3.5 w-3.5" />
                                                    {record ? "Manage" : "Create"}
                                                </Button>
                                            </div>
                                        )}
                                    </div>
                                );
                            })
                        )}
                    </div>
                </CardContent>
            </Card>

            {/* Edit/Create Dialog */}
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className="sm:max-w-[600px]">
                    <DialogHeader>
                        <DialogTitle>Manage Payroll</DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid grid-cols-3 gap-4">
                            <div className="space-y-1">
                                <Label className="text-xs text-muted-foreground">Base Salary</Label>
                                <div className="text-lg font-semibold">₹{editPayroll.base_salary}</div>
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs text-muted-foreground">Hourly Rate ({breakdown.shiftHours}h/day)</Label>
                                <div className="text-lg font-semibold text-muted-foreground">₹{breakdown.hourlyRate.toFixed(2)}/hr</div>
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs text-muted-foreground">Net Salary (Capped + OT)</Label>
                                <div className="text-xl font-bold text-primary">₹{calculateNetSalary(editPayroll)}</div>
                            </div>
                        </div>

                        <div className="grid grid-cols-4 gap-2 border p-3 rounded-md bg-muted/50 text-center">
                            <div className="space-y-1">
                                <Label className="text-muted-foreground text-[10px] uppercase">Present</Label>
                                <div className="text-md font-semibold text-green-600">{breakdown.present}</div>
                            </div>
                            <div className="space-y-1">
                                <Label className="text-muted-foreground text-[10px] uppercase">Half Day</Label>
                                <div className="text-md font-semibold text-orange-600">{breakdown.halfDay}</div>
                            </div>
                            <div className="space-y-1">
                                <Label className="text-muted-foreground text-[10px] uppercase">Absent</Label>
                                <div className="text-md font-semibold text-red-600">{breakdown.absent + breakdown.leave}</div>
                            </div>
                            <div className="space-y-1 border-l pl-2">
                                <Label className="text-muted-foreground text-[10px] uppercase font-bold">Worked Hours</Label>
                                <div className="text-base font-bold">{breakdown.formattedWorkedHours}</div>
                                <div className="text-[10px] text-muted-foreground">of {breakdown.expectedMonthlyHours}h</div>
                            </div>
                        </div>

                        {breakdown.missingCheckOutCount > 0 && (
                            <div className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-md p-2.5">
                                <AlertCircle className="h-4 w-4 shrink-0" />
                                <span>
                                    {breakdown.missingCheckOutCount} day(s) have Check-In without Check-Out and are counted as 0h until regularized or updated in the calendar.
                                </span>
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label>Overtime Amount</Label>
                                <Input
                                    type="number"
                                    value={editPayroll.overtime_amount}
                                    onChange={(e) => setEditPayroll({ ...editPayroll, overtime_amount: Number(e.target.value) })}
                                    placeholder="0.00"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label>Calculated Deductions</Label>
                                <div className="text-lg font-medium text-destructive">-₹{editPayroll.deductions}</div>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label>Payment Status</Label>
                            <Select
                                value={editPayroll.payment_status}
                                onValueChange={(val: any) => setEditPayroll({ ...editPayroll, payment_status: val })}
                            >
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="PENDING">Pending</SelectItem>
                                    <SelectItem value="HOLD">Hold</SelectItem>
                                    <SelectItem value="PAID">Paid</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                    </div>
                    <div className="flex justify-end gap-3">
                        <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleSave}>Save Payroll</Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
