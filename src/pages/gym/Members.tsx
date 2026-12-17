
import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
    Search,
    Plus,
    Filter,
    MoreHorizontal,
    Mail,
    Phone,
    Calendar,
    Edit,
    Trash2,
    Eye,
    CheckCircle,
    AlertCircle,
    Clock,
    IndianRupee,
    Upload,
    Loader2,
    RefreshCw,
    User,
    Users,
    UserCheck,
    UserX,
    ChevronLeft,
    ChevronRight,
    MessageSquare,
    X,
    SlidersHorizontal,
    RotateCcw
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { sendBackgroundPushNotification } from "@/utils/pushNotifications";

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:5000";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent } from "@/components/ui/card";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Label } from "@/components/ui/label";
import { useGym } from "@/hooks/useGym";
import { useSubscription } from "@/hooks/useSubscription";
import { GymMember, GymMembershipPlan, GymMembershipPayment, GymStaff } from "@/types/gym";
import { supabase } from "@/lib/supabase";
import { staffService } from "@/services/staffService";
import { toast } from "sonner";
import { format, addMonths, addDays, addYears, differenceInCalendarDays } from "date-fns";
import { usePermissions } from "@/contexts/PermissionsContext";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { RecordPaymentDialog } from "@/components/payments/RecordPaymentDialog";
import { StatCard } from "@/components/dashboard/StatCard";
import ImportMembersDialog from "@/components/gym/ImportMembersDialog";
import {
    Pagination,
    PaginationContent,
    PaginationEllipsis,
    PaginationItem,
    PaginationLink
} from "@/components/ui/pagination";

const normalizePaymentRemarks = (remarks: string | null | undefined): string =>
    remarks?.replace(/^Membership Subscription/i, "Membership Fee").trim() || "";

const getPaymentActionLabel = (remarks: string | null | undefined, isLatest: boolean): string => {
    const normalizedRemarks = normalizePaymentRemarks(remarks);

    if (isLatest) {
        return normalizedRemarks ? `Pay ${normalizedRemarks}` : "Record Payment";
    }
    return normalizedRemarks ? `Pay ${normalizedRemarks} (Previous)` : "Pay Previous Due";
};

export default function Members() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { gymId, gyms, currentGym: contextGym, loading: gymLoading, isGymInactive } = useGym();
    const currentGym = contextGym || gyms.find(g => g.id === gymId);
    const { hasPermission, role, permissions } = usePermissions();
    const { subscription } = useSubscription();
    const isOwnerOrSuperAdmin = role?.isOwner || permissions?.includes('*');
    const [members, setMembers] = useState<GymMember[]>([]);
    const [plans, setPlans] = useState<GymMembershipPlan[]>([]);
    const [staffList, setStaffList] = useState<GymStaff[]>([]);
    const [currentStaff, setCurrentStaff] = useState<GymStaff | null>(null);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState<string>("all");
    const [paymentFilter, setPaymentFilter] = useState<string>("all");
    const [planFilter, setPlanFilter] = useState<string>("all");
    const [staffFilter, setStaffFilter] = useState<string>("all");
    const [genderFilter, setGenderFilter] = useState<string>("all");
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingMember, setEditingMember] = useState<GymMember | null>(null);
    const [importDialogOpen, setImportDialogOpen] = useState(false);

    const [formData, setFormData] = useState({
        full_name: "",
        email: "",
        phone: "",
        membership_plan_id: "",
        assigned_staff_id: "none",
        join_date: format(new Date(), "yyyy-MM-dd"),
        image_url: "",
        gender: "",
        pt_fee: "0",
        status: "active" as "active" | "expired" | "paused" | "cancelled",
        device_user_id: "",
    });
    const [uploading, setUploading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [renewalType, setRenewalType] = useState<"both" | "plan" | "pt">("both");

    // Renewal State
    const [renewDialogOpen, setRenewDialogOpen] = useState(false);
    const [renewingMember, setRenewingMember] = useState<GymMember | null>(null);
    const [renewFormData, setRenewFormData] = useState({
        plan_id: "",
        start_date: format(new Date(), "yyyy-MM-dd"),
    });

    // History State
    const [historyDialogOpen, setHistoryDialogOpen] = useState(false);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [memberHistory, setMemberHistory] = useState<any[]>([]);
    const [viewingMember, setViewingMember] = useState<GymMember | null>(null);

    // Payment State
    const [recordPaymentOpen, setRecordPaymentOpen] = useState(false);
    const [selectedPaymentMember, setSelectedPaymentMember] = useState<GymMembershipPayment | null>(null);

    // Assign Staff State
    const [assignStaffOpen, setAssignStaffOpen] = useState(false);
    const [assignStaffMember, setAssignStaffMember] = useState<GymMember | null>(null);
    const [selectedStaffId, setSelectedStaffId] = useState<string>("none");
    const [showOnlyMyMembers, setShowOnlyMyMembers] = useState(false);
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(10);

    useEffect(() => {
        const filter = searchParams.get('filter');
        if (filter === 'my') {
            setShowOnlyMyMembers(true);
        } else if (filter === 'due' || filter === 'unpaid') {
            setStatusFilter('due');
        } else if (filter === 'active' || filter === 'expired' || filter === 'expiring_soon') {
            setStatusFilter(filter);
        } else {
            setShowOnlyMyMembers(false);
        }

        const planParam = searchParams.get('plan');
        if (planParam) setPlanFilter(planParam);

        const search = searchParams.get('search');
        if (search) {
            setSearchQuery(search);
        }
    }, [searchParams]);

    useEffect(() => {
        if (gymId) {
            fetchMembers();
            fetchPlans();
            fetchStaffList();
        }
    }, [gymId]);

    useEffect(() => {
        const fetchCurrentStaff = async () => {
            if (role?.staff_id) {
                try {
                    const { data: staffData } = await supabase
                        .from('gym_staff')
                        .select(`
                            *,
                            gym_roles (id, name)
                        `)
                        .eq('id', role.staff_id)
                        .maybeSingle();

                    if (staffData) {
                        let fullName = staffData.full_name;
                        if (staffData.user_id) {
                            const { data: profileData } = await supabase
                                .from('profiles')
                                .select('full_name')
                                .eq('user_id', staffData.user_id)
                                .maybeSingle();
                            if (profileData?.full_name) {
                                fullName = profileData.full_name;
                            }
                        }
                        setCurrentStaff({
                            ...staffData,
                            full_name: fullName
                        } as any);
                    }
                } catch (err) {
                    console.error("Failed to fetch current staff record", err);
                }
            }
        };
        fetchCurrentStaff();
    }, [role?.staff_id]);

    const getDropdownStaffOptions = () => {
        if (hasPermission('view_staff') || isOwnerOrSuperAdmin) {
            return staffList;
        }
        if (role?.staff_id) {
            if (currentStaff) {
                return [currentStaff];
            }
            return [{
                id: role.staff_id,
                full_name: role.name || "Staff",
                gym_roles: { name: role.staffRoleName || "Staff" }
            } as any];
        }
        return [];
    };

    const getAssignedStaffDisplayText = (member: GymMember | null = editingMember) => {
        if (!member?.assigned_staff_id) return "No Assigned Staff";

        const staffObj = staffList.find(s => s.id === member.assigned_staff_id)
            || member.gym_staff;

        if (staffObj) {
            const roleName = staffObj.gym_roles?.name?.replace(/_/g, ' ');
            const formattedRoleName = roleName ? ` (${roleName.charAt(0).toUpperCase() + roleName.slice(1)})` : '';
            return `${staffObj.full_name}${formattedRoleName}`;
        }

        return "Assigned Staff";
    };

    const fetchMembers = async () => {
        try {
            if (members.length === 0) setLoading(true);
            const { data, error } = await supabase
                .from("gym_members")
                .select(`
                    *,
                    gym_membership_plans (
                        name
                    ),
                    gym_membership_history (
                        id,
                        plan_id,
                        payment_status,
                        is_active
                    ),
                    gym_membership_payments (
                        id,
                        total_amount,
                        paid_amount,
                        due_amount,
                        payment_status,
                        created_at,
                        remarks,
                        membership_history_id
                    ),
                    gym_staff (
                        id,
                        full_name,
                        gym_roles (
                            id,
                            name
                        )
                    )
                `)
                .eq("gym_id", gymId)
                .eq("is_deleted", false)
                .order("created_at", { ascending: false });

            if (error) throw error;
            setMembers(data as any || []);
        } catch (error: any) {
            toast.error("Failed to fetch members: " + error.message);
        } finally {
            setLoading(false);
        }
    };

    const fetchPlans = async () => {
        const { data } = await supabase
            .from("gym_membership_plans")
            .select("*")
            .eq("gym_id", gymId)
            .eq("is_deleted", false)
            .eq("status", "active");

        if (data) setPlans(data);
    };

    const fetchStaffList = async () => {
        try {
            const data = await staffService.getStaff(gymId!);
            setStaffList(data || []);
        } catch (error) {
            console.error("Failed to fetch staff list", error);
        }
    };

    const handleOpenDialog = async (member?: GymMember) => {
        if (member) {
            setEditingMember(member);
            let deviceId = "";
            try {
                const { data } = await supabase
                    .from('gym_device_mappings')
                    .select('device_user_id')
                    .eq('gym_id', gymId)
                    .eq('user_type', 'member')
                    .eq('member_id', member.id)
                    .maybeSingle();
                if (data) deviceId = data.device_user_id;
            } catch (err) { console.error("Failed to fetch device mapping", err); }

            setFormData({
                full_name: member.full_name,
                email: member.email || "",
                phone: member.phone || "",
                membership_plan_id: member.membership_plan_id?.toString() || "",
                assigned_staff_id: member.assigned_staff_id?.toString() || "none",
                join_date: member.join_date,
                image_url: member.image_url || "",
                gender: member.gender || "",
                pt_fee: member.pt_fee?.toString() || "0",
                status: member.status,
                device_user_id: deviceId
            });
        } else {
            setEditingMember(null);
            setFormData({
                full_name: "",
                email: "",
                phone: "",
                membership_plan_id: "",
                assigned_staff_id: "none",
                join_date: format(new Date(), "yyyy-MM-dd"),
                image_url: "",
                gender: "",
                pt_fee: "0",
                status: "active",
                device_user_id: ""
            });
        }
        setDialogOpen(true);
    };

    const calculateExpiry = (joinDate: string, planId: string) => {
        const plan = plans.find(p => p.id.toString() === planId);
        if (!plan) return null;

        const start = new Date(joinDate);
        if (plan.duration_unit === 'month') return format(addMonths(start, plan.duration_value), 'yyyy-MM-dd');
        if (plan.duration_unit === 'year') return format(addYears(start, plan.duration_value), 'yyyy-MM-dd');
        if (plan.duration_unit === 'day') return format(addDays(start, plan.duration_value), 'yyyy-MM-dd');
        return null;
    };

    const handleOpenRenewDialog = (member: GymMember) => {
        setRenewingMember(member);
        setRenewFormData({
            plan_id: member.membership_plan_id?.toString() || "",
            start_date: format(new Date(), "yyyy-MM-dd"),
        });
        setRenewalType(member.pt_fee && member.pt_fee > 0 ? "both" : "plan");
        setRenewDialogOpen(true);
    };

    const handleOpenAssignStaff = (member: GymMember) => {
        setAssignStaffMember(member);
        setSelectedStaffId(member.assigned_staff_id?.toString() || "none");
        setAssignStaffOpen(true);
    };

    const handleAssignStaffSubmit = async () => {
        if (!assignStaffMember || !gymId) return;

        try {
            const { error } = await supabase
                .from("gym_members")
                .update({ assigned_staff_id: selectedStaffId === "none" ? null : parseInt(selectedStaffId) })
                .eq("id", assignStaffMember.id);

            if (error) throw error;

            toast.success("Staff assigned successfully");
            setAssignStaffOpen(false);
            fetchMembers();
        } catch (error: any) {
            toast.error("Failed to assign Staff: " + error.message);
        }
    };

    const handleViewHistory = async (member: GymMember) => {
        setViewingMember(member);
        setHistoryDialogOpen(true);
        setHistoryLoading(true);
        try {
            // 1. Fetch History
            const { data: historyData, error: historyError } = await supabase
                .from("gym_membership_history")
                .select(`
                    *,
                    gym_membership_plans (
                        name
                    )
                `)
                .eq("member_id", member.id)
                .order("start_date", { ascending: false });

            if (historyError) throw historyError;

            if (!historyData || historyData.length === 0) {
                setMemberHistory([]);
                return;
            }

            // 2. Fetch Payments for these history records
            const historyIds = historyData.map(h => h.id);
            const { data: paymentsData, error: paymentsError } = await supabase
                .from("gym_membership_payments")
                .select("*")
                .in("membership_history_id", historyIds);

            if (paymentsError) {
                console.error("Error fetching payments history:", paymentsError);
            }

            // 3. Merge Payments into History
            const mergedHistory = historyData.map(history => {
                const associatedPayments = paymentsData?.filter(p => p.membership_history_id === history.id) || [];
                // Sort by created_at desc to get latest if multiple
                associatedPayments.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

                return {
                    ...history,
                    gym_membership_payments: associatedPayments
                };
            });

            setMemberHistory(mergedHistory);
        } catch (error: any) {
            toast.error("Failed to load history: " + error.message);
        } finally {
            setHistoryLoading(false);
        }
    };

    const handleRenewSubmit = async () => {
        if (!gymId || !renewingMember) return;

        // If not renewing PT only, plan_id is required
        if (renewalType !== "pt" && !renewFormData.plan_id) {
            toast.error("Please select a plan");
            return;
        }

        try {
            if (renewalType === "pt") {
                // Fetch the latest history record for this member to link the PT payment
                const { data: latestHistory, error: historyError } = await supabase
                    .from("gym_membership_history")
                    .select("id")
                    .eq("member_id", renewingMember.id)
                    .order("end_date", { ascending: false })
                    .limit(1)
                    .maybeSingle();

                if (historyError) throw historyError;

                if (!latestHistory) {
                    toast.error("No membership history found. Please renew membership plan first.");
                    return;
                }

                if (!renewingMember.pt_fee || renewingMember.pt_fee <= 0) {
                    toast.error("Member does not have a PT Fee configured.");
                    return;
                }

                // Calculate renewal invoice due date based on gym's global grace period setting
                const dueGraceDays = currentGym?.notification_settings?.overdue_payment?.payment_due_grace_days !== undefined
                    ? Number(currentGym.notification_settings.overdue_payment.payment_due_grace_days)
                    : (currentGym?.notification_settings?.overdue_payment?.new_member_due_days !== undefined
                        ? Number(currentGym.notification_settings.overdue_payment.new_member_due_days)
                        : 3);
                let renewalBillingDate = renewFormData.start_date || new Date().toISOString().split('T')[0];
                if (dueGraceDays > 0 && renewFormData.start_date) {
                    const d = new Date(renewFormData.start_date);
                    d.setDate(d.getDate() + dueGraceDays);
                    renewalBillingDate = d.toISOString().split('T')[0];
                }

                // Insert only the PT Payment record linked to that history
                const { error: ptError } = await supabase
                    .from("gym_membership_payments")
                    .insert({
                        membership_history_id: latestHistory.id,
                        member_id: renewingMember.id,
                        gym_id: gymId,
                        total_amount: renewingMember.pt_fee,
                        paid_amount: 0,
                        due_amount: renewingMember.pt_fee,
                        payment_status: 'unpaid',
                        billing_date: renewalBillingDate,
                        remarks: 'Personal Training Fee'
                    });

                if (ptError) throw ptError;

                // Create a record in gym_pt_history table
                const ptEndDate = format(addMonths(new Date(renewFormData.start_date), 1), 'yyyy-MM-dd');
                const { error: ptHistError } = await supabase
                    .from("gym_pt_history")
                    .insert({
                        gym_id: gymId,
                        member_id: renewingMember.id,
                        assigned_staff_id: renewingMember.assigned_staff_id,
                        start_date: renewFormData.start_date,
                        end_date: ptEndDate,
                        pt_fee: renewingMember.pt_fee,
                        status: 'active',
                        renewed_at: new Date().toISOString()
                    });

                if (ptHistError) throw ptHistError;



                toast.success("Personal Training Fee renewed successfully");
                setRenewDialogOpen(false);
                fetchMembers();
                return;
            }

            const expiry = calculateExpiry(renewFormData.start_date, renewFormData.plan_id);
            if (!expiry) {
                toast.error("Invalid plan or date");
                return;
            }

            // 1. Update Member
            const { error: updateError } = await supabase
                .from("gym_members")
                .update({
                    membership_plan_id: parseInt(renewFormData.plan_id),
                    join_date: renewFormData.start_date, // Optionally update reference join date or keep original
                    expiry_date: expiry,
                    status: 'active',
                    is_active: true
                })
                .eq("id", renewingMember.id);

            if (updateError) throw updateError;

            // 2. Add History Entry
            const { data: historyData, error: historyError } = await supabase
                .from("gym_membership_history")
                .insert({
                    gym_id: gymId,
                    member_id: renewingMember.id,
                    plan_id: parseInt(renewFormData.plan_id),
                    start_date: renewFormData.start_date,
                    end_date: expiry,
                    renewed_at: new Date().toISOString()
                })
                .select()
                .single();

            if (historyError) {
                console.error("History insert error:", historyError);
                toast.warning("Member renewed but history log failed");
            } else if (historyData) {
                // 3. Create Payment Record (Unpaid)
                const plan = plans.find(p => p.id === parseInt(renewFormData.plan_id));
                if (plan) {
                    // Calculate renewal invoice due date based on gym's global grace period setting
                    const dueGraceDays = currentGym?.notification_settings?.overdue_payment?.payment_due_grace_days !== undefined
                        ? Number(currentGym.notification_settings.overdue_payment.payment_due_grace_days)
                        : (currentGym?.notification_settings?.overdue_payment?.new_member_due_days !== undefined
                            ? Number(currentGym.notification_settings.overdue_payment.new_member_due_days)
                            : 3);
                    let renewalBillingDate = renewFormData.start_date || new Date().toISOString().split('T')[0];
                    if (dueGraceDays > 0 && renewFormData.start_date) {
                        const d = new Date(renewFormData.start_date);
                        d.setDate(d.getDate() + dueGraceDays);
                        renewalBillingDate = d.toISOString().split('T')[0];
                    }

                    await supabase
                        .from("gym_membership_payments")
                        .insert({
                            membership_history_id: historyData.id,
                            member_id: renewingMember.id,
                            gym_id: gymId,
                            total_amount: plan.price,
                            paid_amount: 0,
                            due_amount: plan.price,
                            payment_status: 'unpaid',
                            billing_date: renewalBillingDate,
                            remarks: 'Membership Fee'
                        });

                    if (renewalType === "both" && renewingMember.pt_fee && renewingMember.pt_fee > 0) {
                        await supabase
                            .from("gym_membership_payments")
                            .insert({
                                membership_history_id: historyData.id,
                                member_id: renewingMember.id,
                                gym_id: gymId,
                                total_amount: renewingMember.pt_fee,
                                paid_amount: 0,
                                due_amount: renewingMember.pt_fee,
                                payment_status: 'unpaid',
                                billing_date: renewalBillingDate,
                                remarks: 'Personal Training Fee'
                            });

                        // Insert PT subscription history log
                        await supabase
                            .from("gym_pt_history")
                            .insert({
                                gym_id: gymId,
                                member_id: renewingMember.id,
                                assigned_staff_id: renewingMember.assigned_staff_id,
                                start_date: renewFormData.start_date,
                                end_date: expiry, // Align with core plan expiry date
                                pt_fee: renewingMember.pt_fee,
                                status: 'active',
                                renewed_at: new Date().toISOString()
                            });
                    }
                }

                // Create in-app notification & background Chrome push
                supabase.auth.getUser().then(({ data: { user } }) => {
                    const notifTitle = "Membership Renewed";
                    const notifMessage = `${renewingMember.full_name} renewed their membership with ${plan ? plan.name : 'a plan'}.`;
                    supabase
                        .from("notifications")
                        .insert({
                            gym_id: gymId,
                            title: notifTitle,
                            message: notifMessage,
                            type: "new_member",
                            triggered_by: user?.id || null
                        })
                        .select("id")
                        .single()
                        .then(({ data: insertedNotif, error: notifErr }) => {
                            if (notifErr) {
                                console.error("Error creating renewal notification:", notifErr);
                            } else if (gymId) {
                                sendBackgroundPushNotification({
                                    gymId,
                                    title: notifTitle,
                                    body: notifMessage,
                                    type: "new_member",
                                    url: "/members",
                                    tag: insertedNotif?.id ? `gymatrix-notif-${insertedNotif.id}` : undefined
                                });
                            }
                        });
                });

                toast.success("Membership renewed successfully");
            }

            setRenewDialogOpen(false);
            fetchMembers();
        } catch (error: any) {
            toast.error("Renewal failed: " + error.message);
        }
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!e.target.files || e.target.files.length === 0) {
            return;
        }
        if (!gymId) return;

        const file = e.target.files[0];

        // Validation: Max 5MB
        if (file.size > 5 * 1024 * 1024) {
            toast.error("Image size must be less than 5MB");
            return;
        }

        const fileExt = file.name.split('.').pop();
        const fileName = `${gymId}/${Math.random()}.${fileExt}`;
        const filePath = `${fileName}`;

        setUploading(true);

        try {
            const { error: uploadError } = await supabase.storage
                .from('gym_assets')
                .upload(filePath, file, {
                    contentType: file.type,
                    upsert: false
                });

            if (uploadError) {
                throw uploadError;
            }

            const { data } = supabase.storage
                .from('gym_assets')
                .getPublicUrl(filePath);

            setFormData({ ...formData, image_url: data.publicUrl });
            toast.success("Image uploaded successfully");
        } catch (error: any) {
            toast.error("Error uploading image: " + error.message);
        } finally {
            setUploading(false);
        }
    };


    const handleSubmit = async () => {
        if (!gymId || submitting) return;
        if (!formData.full_name.trim()) {
            toast.error("Full Name is required");
            return;
        }

        if (!formData.membership_plan_id) {
            toast.error("Membership Plan is required");
            return;
        }

        setSubmitting(true);
        try {
            // Subscription Member Limit Check
            if (!editingMember && subscription) {
                try {
                    // Count active/valid members across ALL gyms of this owner
                    const { count, error: countError } = await supabase
                        .from("gym_members")
                        .select("*", { count: 'exact', head: true })
                        .in('gym_id', gyms.map(g => g.id))
                        .eq('is_deleted', false);

                    if (countError) throw countError;

                    if (count !== null && count >= (subscription.max_members || 0)) {
                        toast.error(`Member limit reached! Your ${subscription.status === 'trial' ? 'trial' : 'plan'} allows ${subscription.max_members} members. Upgrade to add more.`);
                        setDialogOpen(false);
                        navigate("/pricing");
                        return;
                    }
                } catch (error) {
                    console.error("Error checking member limit:", error);
                    // Continue if check fails? Or block? Usually safer to block or log.
                }
            }
            const expiry_date = formData.membership_plan_id
                ? calculateExpiry(formData.join_date, formData.membership_plan_id)
                : null;

            const payload = {
                gym_id: gymId,
                full_name: formData.full_name,
                email: formData.email,
                phone: formData.phone,
                membership_plan_id: formData.membership_plan_id ? parseInt(formData.membership_plan_id) : null,
                assigned_staff_id: formData.assigned_staff_id && formData.assigned_staff_id !== "none" ? parseInt(formData.assigned_staff_id) : null,
                join_date: formData.join_date,
                expiry_date: expiry_date,
                image_url: formData.image_url || null,
                gender: formData.gender || null,
                pt_fee: parseFloat(formData.pt_fee) || 0,
                status: formData.status,
                is_active: formData.status === 'active',
                is_deleted: false
            };

            let savedMemberId = null;

            if (editingMember) {
                const { error } = await supabase
                    .from("gym_members")
                    .update(payload)
                    .eq("id", editingMember.id);

                if (error) throw error;
                savedMemberId = editingMember.id;

                // Check if they are newly assigned a staff during update
                const isNewlyAssignedStaff =
                    (!editingMember.assigned_staff_id || editingMember.assigned_staff_id === null) &&
                    (payload.assigned_staff_id !== null && payload.pt_fee > 0);

                if (isNewlyAssignedStaff) {
                    const { data: historyData, error: historyFetchError } = await supabase
                        .from("gym_membership_history")
                        .select("id")
                        .eq("member_id", editingMember.id)
                        .order("end_date", { ascending: false })
                        .limit(1)
                        .maybeSingle();

                    if (!historyFetchError && historyData) {
                        // Create initial PT payment record
                        await supabase
                            .from("gym_membership_payments")
                            .insert({
                                membership_history_id: historyData.id,
                                member_id: editingMember.id,
                                gym_id: gymId,
                                total_amount: payload.pt_fee,
                                paid_amount: 0,
                                due_amount: payload.pt_fee,
                                payment_status: 'unpaid',
                                billing_date: payload.join_date,
                                remarks: 'Personal Training Fee'
                            });

                        // Create initial PT history record
                        const ptEndDate = payload.expiry_date || format(addMonths(new Date(payload.join_date), 1), 'yyyy-MM-dd');
                        await supabase
                            .from("gym_pt_history")
                            .insert({
                                gym_id: gymId,
                                member_id: editingMember.id,
                                assigned_staff_id: payload.assigned_staff_id,
                                start_date: payload.join_date,
                                end_date: ptEndDate,
                                pt_fee: payload.pt_fee,
                                status: 'active',
                                renewed_at: new Date().toISOString()
                            });
                    }
                }

                toast.success("Member updated successfully");
            } else {
                const { data: newMember, error } = await supabase
                    .from("gym_members")
                    .insert(payload)
                    .select()
                    .single();

                if (error) throw error;
                savedMemberId = newMember.id;

                // Create in-app notification & background Chrome push
                supabase.auth.getUser().then(({ data: { user } }) => {
                    const plan = plans.find(p => p.id === payload.membership_plan_id);
                    const notifTitle = "New Member Registered";
                    const notifMessage = `${newMember.full_name} has joined the gym on ${plan ? plan.name : 'a plan'}.`;
                    supabase
                        .from("notifications")
                        .insert({
                            gym_id: gymId,
                            title: notifTitle,
                            message: notifMessage,
                            type: "new_member",
                            triggered_by: user?.id || null
                        })
                        .select("id")
                        .single()
                        .then(({ data: insertedNotif, error: notifErr }) => {
                            if (notifErr) {
                                console.error("Error creating registration notification:", notifErr);
                            } else if (gymId) {
                                sendBackgroundPushNotification({
                                    gymId,
                                    title: notifTitle,
                                    body: notifMessage,
                                    type: "new_member",
                                    url: "/members",
                                    tag: insertedNotif?.id ? `gymatrix-notif-${insertedNotif.id}` : undefined
                                });
                            }
                        });
                });

                // Automated WhatsApp Welcome message via Meta Cloud API
                if (newMember?.phone) {
                    const plan = plans.find(p => p.id === payload.membership_plan_id);
                    fetch(`${BACKEND_URL}/api/whatsapp/send`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            gymId,
                            recipientPhone: newMember.phone,
                            recipientName: newMember.full_name,
                            eventType: "welcome",
                            templateName: "gym_member_welcome_v1",
                            languageCode: "en_US",
                            variables: [
                                newMember.full_name,
                                currentGym?.name || "Our Gym",
                                plan ? plan.name : "Membership",
                                payload.join_date || new Date().toISOString().split('T')[0],
                                payload.expiry_date || "N/A"
                            ]
                        })
                    }).catch(err => console.error("Error triggering welcome WhatsApp message:", err));
                }

                // Add history entry for new member if plan is selected
                if (newMember && payload.membership_plan_id && payload.expiry_date) {
                    // Add history entry for new member if plan is selected
                    const { data: historyData, error: historyError } = await supabase
                        .from("gym_membership_history")
                        .insert({
                            gym_id: gymId,
                            member_id: newMember.id,
                            plan_id: payload.membership_plan_id,
                            start_date: payload.join_date,
                            end_date: payload.expiry_date,
                            renewed_at: null
                        })
                        .select()
                        .single();

                    if (!historyError && historyData) {
                        const plan = plans.find(p => p.id === payload.membership_plan_id);
                        if (plan) {
                            // Calculate initial invoice due date based on gym's global grace period setting
                            const dueGraceDays = currentGym?.notification_settings?.overdue_payment?.payment_due_grace_days !== undefined
                                ? Number(currentGym.notification_settings.overdue_payment.payment_due_grace_days)
                                : (currentGym?.notification_settings?.overdue_payment?.new_member_due_days !== undefined
                                    ? Number(currentGym.notification_settings.overdue_payment.new_member_due_days)
                                    : 3);
                            let initialBillingDate = payload.join_date || new Date().toISOString().split('T')[0];
                            if (dueGraceDays > 0 && payload.join_date) {
                                const d = new Date(payload.join_date);
                                d.setDate(d.getDate() + dueGraceDays);
                                initialBillingDate = d.toISOString().split('T')[0];
                            }

                            await supabase
                                .from("gym_membership_payments")
                                .insert({
                                    membership_history_id: historyData.id,
                                    member_id: newMember.id,
                                    gym_id: gymId,
                                    total_amount: plan.price,
                                    paid_amount: 0,
                                    due_amount: plan.price,
                                    payment_status: 'unpaid',
                                    billing_date: initialBillingDate,
                                    remarks: 'Membership Fee'
                                });

                            if (payload.pt_fee && payload.pt_fee > 0) {
                                await supabase
                                    .from("gym_membership_payments")
                                    .insert({
                                        membership_history_id: historyData.id,
                                        member_id: newMember.id,
                                        gym_id: gymId,
                                        total_amount: payload.pt_fee,
                                        paid_amount: 0,
                                        due_amount: payload.pt_fee,
                                        payment_status: 'unpaid',
                                        billing_date: initialBillingDate,
                                        remarks: 'Personal Training Fee'
                                    });

                                // Create initial record in gym_pt_history table
                                const ptEndDate = payload.expiry_date || format(addMonths(new Date(payload.join_date), 1), 'yyyy-MM-dd');
                                await supabase
                                    .from("gym_pt_history")
                                    .insert({
                                        gym_id: gymId,
                                        member_id: newMember.id,
                                        assigned_staff_id: payload.assigned_staff_id,
                                        start_date: payload.join_date,
                                        end_date: ptEndDate,
                                        pt_fee: payload.pt_fee,
                                        status: 'active',
                                        renewed_at: new Date().toISOString()
                                    });
                            }
                        }
                    }
                }

                toast.success("Member added successfully");
            }

            // Save device mapping
            if (savedMemberId) {
                const { data: existingMap } = await supabase
                    .from('gym_device_mappings')
                    .select('id')
                    .eq('gym_id', gymId)
                    .eq('user_type', 'member')
                    .eq('member_id', savedMemberId)
                    .maybeSingle();

                if (formData.device_user_id) {
                    if (existingMap) {
                        await supabase.from('gym_device_mappings').update({ device_user_id: formData.device_user_id }).eq('id', existingMap.id);
                    } else {
                        await supabase.from('gym_device_mappings').insert({
                            gym_id: gymId,
                            device_user_id: formData.device_user_id,
                            user_type: 'member',
                            member_id: savedMemberId
                        });
                    }
                } else if (existingMap) {
                    await supabase.from('gym_device_mappings').delete().eq('id', existingMap.id);
                }
            }

            setDialogOpen(false);
            fetchMembers();
        } catch (error: any) {
            toast.error("Operation failed: " + error.message);
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = async (id: number) => {
        if (!confirm("Are you sure you want to delete this member?")) return;

        try {
            const { error } = await supabase
                .from("gym_members")
                .update({ is_deleted: true })
                .eq("id", id);

            if (error) throw error;
            toast.success("Member deleted successfully");
            fetchMembers();
        } catch (error: any) {
            toast.error("Failed to delete member: " + error.message);
        }
    };

    const getMemberStatusDisplay = (member: GymMember) => {
        // If manually set to non-active, respect that
        if (member.status === 'paused' || member.status === 'cancelled') {
            return {
                label: member.status.charAt(0).toUpperCase() + member.status.slice(1),
                variant: "secondary" as const,
                className: ""
            };
        }

        if (!member.expiry_date) {
            return {
                label: member.status.charAt(0).toUpperCase() + member.status.slice(1),
                variant: member.status === 'active' ? "default" : "destructive" as const,
                className: member.status === 'active' ? "bg-success hover:bg-success/80" : ""
            };
        }

        const daysUntilExpiry = differenceInCalendarDays(new Date(member.expiry_date), new Date());

        if (daysUntilExpiry < 0) {
            return {
                label: "Expired",
                variant: "destructive" as const,
                className: ""
            };
        }

        if (daysUntilExpiry === 0) {
            return {
                label: "Expires Today",
                variant: "destructive" as const,
                className: "bg-orange-500 hover:bg-orange-600 border-orange-600"
            };
        }

        if (daysUntilExpiry <= 5) {
            return {
                label: `Expires in ${daysUntilExpiry} days`,
                variant: "secondary" as const,
                className: "bg-yellow-500/15 text-yellow-600 border-yellow-200 dark:bg-yellow-500/10 dark:text-yellow-400 dark:border-yellow-900"
            };
        }

        return {
            label: "Active",
            variant: "default" as const,
            className: "bg-success hover:bg-success/80"
        };
    };

    const filteredMembers = members.filter(member => {
        // 1. Search Query (Name, Phone, Email)
        const query = searchQuery.trim().toLowerCase();
        if (query) {
            const matchesSearch =
                member.full_name?.toLowerCase().includes(query) ||
                member.email?.toLowerCase().includes(query) ||
                member.phone?.includes(query);
            if (!matchesSearch) return false;
        }

        // 2. Staff filter (My Members or assigned staff dropdown)
        if (showOnlyMyMembers && role?.staff_id) {
            if (member.assigned_staff_id !== role.staff_id) return false;
        }

        if (staffFilter !== "all") {
            if (staffFilter === "unassigned") {
                if (member.assigned_staff_id) return false;
            } else {
                if (String(member.assigned_staff_id) !== staffFilter) return false;
            }
        }

        // 3. Plan filter
        if (planFilter !== "all") {
            if (String(member.membership_plan_id) !== planFilter) return false;
        }

        // 4. Gender filter
        if (genderFilter !== "all") {
            if (member.gender?.toLowerCase() !== genderFilter.toLowerCase()) return false;
        }

        // 5. Membership Status filter
        const daysUntilExpiry = member.expiry_date
            ? differenceInCalendarDays(new Date(member.expiry_date), new Date())
            : null;
        const isPaused = member.is_active === false || member.status === 'paused' || member.status === 'cancelled';
        const isExpired = member.status === 'expired' || (daysUntilExpiry !== null && daysUntilExpiry < 0);
        const isExpiringSoon = daysUntilExpiry !== null && daysUntilExpiry >= 0 && daysUntilExpiry <= 7 && !isPaused;

        if (statusFilter === "active") {
            if (isPaused || isExpired) return false;
        } else if (statusFilter === "expiring_soon") {
            if (!isExpiringSoon) return false;
        } else if (statusFilter === "expired") {
            if (!isExpired) return false;
        }

        // 6. Payment Status filter
        const effectivePaymentFilter = statusFilter === "due" ? "due" : paymentFilter;
        if (effectivePaymentFilter !== "all") {
            const payments = member.gym_membership_payments || [];
            const totalDue = payments.reduce((sum, p) => sum + (p.payment_status !== 'paid' ? (p.due_amount || 0) : 0), 0);
            const hasUnpaid = payments.some(p => p.payment_status === 'unpaid' && (p.due_amount || 0) > 0);
            const hasPartial = payments.some(p => p.payment_status === 'partial');

            if (effectivePaymentFilter === "due") {
                if (totalDue <= 0 && !hasUnpaid) return false;
            } else if (effectivePaymentFilter === "paid") {
                if (totalDue > 0 || hasUnpaid || hasPartial) return false;
            } else if (effectivePaymentFilter === "partial") {
                if (!hasPartial) return false;
            }
        }

        return true;
    });

    // Statistics calculations
    const statsMembers = showOnlyMyMembers && role?.staff_id
        ? members.filter(member => member.assigned_staff_id === role.staff_id)
        : members;

    const totalMembersCount = statsMembers.length;

    const activeMembersCount = statsMembers.filter(member => {
        const isPaused = member.is_active === false || member.status === 'paused' || member.status === 'cancelled';
        const days = member.expiry_date ? differenceInCalendarDays(new Date(member.expiry_date), new Date()) : null;
        const isExpired = member.status === 'expired' || (days !== null && days < 0);
        return !isPaused && !isExpired;
    }).length;

    const expiringSoonMembersCount = statsMembers.filter(member => {
        if (!member.expiry_date) return false;
        const isPaused = member.is_active === false || member.status === 'paused' || member.status === 'cancelled';
        const days = differenceInCalendarDays(new Date(member.expiry_date), new Date());
        return !isPaused && days >= 0 && days <= 7;
    }).length;

    const expiredMembersCount = statsMembers.filter(member => {
        const days = member.expiry_date ? differenceInCalendarDays(new Date(member.expiry_date), new Date()) : null;
        return member.status === 'expired' || (days !== null && days < 0);
    }).length;

    const paymentDueMembersCount = statsMembers.filter(member => {
        const payments = member.gym_membership_payments || [];
        return payments.some(p => p.payment_status !== 'paid' && (p.due_amount || 0) > 0);
    }).length;

    const pausedMembersCount = statsMembers.filter(member => {
        return member.is_active === false || member.status === 'paused' || member.status === 'cancelled';
    }).length;

    const pendingDuesTotal = statsMembers.reduce((sum, member) => {
        const payments = (member.gym_membership_payments || []).filter(p => {
            if (p.remarks === 'Personal Training Fee') {
                return !!(member.assigned_staff_id?.toString() === role?.staff_id?.toString());
            }
            return true;
        });
        const unpaid = payments.reduce((pSum, p) => pSum + (p.payment_status !== 'paid' ? (p.due_amount || 0) : 0), 0);
        return sum + unpaid;
    }, 0);

    const activeFilterCount = (searchQuery ? 1 : 0) +
        (statusFilter !== "all" ? 1 : 0) +
        (planFilter !== "all" ? 1 : 0) +
        (staffFilter !== "all" ? 1 : 0) +
        (genderFilter !== "all" ? 1 : 0);

    const handleClearAllFilters = () => {
        setSearchQuery("");
        setStatusFilter("all");
        setPaymentFilter("all");
        setPlanFilter("all");
        setStaffFilter("all");
        setGenderFilter("all");
        setCurrentPage(1);
    };

    // Pagination calculations
    const totalPages = Math.ceil(filteredMembers.length / itemsPerPage);
    const validCurrentPage = Math.max(1, Math.min(currentPage, totalPages || 1));
    const startIndex = (validCurrentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    const paginatedMembers = filteredMembers.slice(startIndex, endIndex);

    return (
        <>
            {gymLoading || (loading && !members.length && gymId) ? (
                <div className="flex justify-center items-center h-64">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
            ) : (
                <>
                    <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center mb-6">
                        <div className="flex-1 w-full sm:max-w-md relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search by name, phone, email..."
                                className="pl-9 pr-8"
                                value={searchQuery}
                                onChange={(e) => {
                                    setSearchQuery(e.target.value);
                                    setCurrentPage(1);
                                }}
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearchQuery("");
                                        setCurrentPage(1);
                                    }}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            )}
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto mt-2 sm:mt-0">
                            {role?.staff_id && (
                                <Button
                                    variant={showOnlyMyMembers ? "default" : "outline"}
                                    size="sm"
                                    onClick={() => {
                                        setShowOnlyMyMembers(!showOnlyMyMembers);
                                        setCurrentPage(1);
                                    }}
                                    className={cn(
                                        "h-10 px-4 transition-all duration-200 w-full sm:w-auto order-3 sm:order-1",
                                        showOnlyMyMembers && "bg-primary text-primary-foreground shadow-glow border-none"
                                    )}
                                    disabled={isGymInactive}
                                >
                                    <User className="h-4 w-4 mr-2" />
                                    My Members
                                </Button>
                            )}
                            {hasPermission('add_members') && (
                                <Button
                                    variant="outline"
                                    className="border-primary/20 hover:bg-primary/5 text-primary h-10 px-4 transition-all duration-200 w-full sm:w-auto order-2 sm:order-2"
                                    onClick={() => setImportDialogOpen(true)}
                                    disabled={isGymInactive}
                                >
                                    <Upload className="h-4 w-4 mr-2" />
                                    Import Members
                                </Button>
                            )}
                            {hasPermission('add_members') && (
                                <Dialog open={dialogOpen} onOpenChange={(open) => {
                                    if (isGymInactive && open) {
                                        toast.error("This gym is inactive due to plan limits. Cannot add members.");
                                        return;
                                    }
                                    setDialogOpen(open);
                                }}>
                                    <DialogTrigger asChild>
                                        <Button
                                            className="hidden lg:inline-flex gradient-primary shadow-glow h-10 px-4 w-full sm:w-auto order-1 sm:order-3"
                                            onClick={(e) => {
                                                if (isGymInactive) {
                                                    e.preventDefault();
                                                    return;
                                                }
                                                handleOpenDialog();
                                            }}
                                            disabled={isGymInactive}
                                        >
                                            <Plus className="h-4 w-4 mr-2" />
                                            Add Member
                                        </Button>
                                    </DialogTrigger>
                                    <DialogContent className="sm:max-w-[600px] p-0 overflow-hidden max-h-[92vh] sm:max-h-[90vh] flex flex-col">
                                        <DialogHeader className="p-6 pb-2 shrink-0">
                                            <DialogTitle>{editingMember ? "Edit Member" : "Register New Member"}</DialogTitle>
                                        </DialogHeader>

                                        <div className="flex-1 overflow-y-auto px-6 pb-6 min-h-0">
                                            <div className="space-y-6 mt-4">
                                                {/* Profile Image Section */}
                                                <div className="flex flex-col items-center gap-4 p-4 rounded-xl bg-muted/30 border border-dashed border-muted-foreground/20">
                                                    <Avatar className="h-24 w-24 border-2 border-background shadow-md">
                                                        <AvatarImage src={formData.image_url} />
                                                        <AvatarFallback className="bg-primary/10 text-primary text-3xl font-bold uppercase">
                                                            {formData.full_name ? formData.full_name.substring(0, 2) : "M"}
                                                        </AvatarFallback>
                                                    </Avatar>
                                                    <div className="w-full space-y-2">
                                                        <Label htmlFor="imageUpload" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Profile Image</Label>
                                                        <div className="flex gap-2">
                                                            <Input
                                                                id="imageUpload"
                                                                type="file"
                                                                accept="image/*"
                                                                onChange={handleFileUpload}
                                                                disabled={uploading}
                                                                className="cursor-pointer h-9 text-sm"
                                                            />
                                                            {uploading && (
                                                                <div className="flex items-center px-3 border rounded-md bg-muted">
                                                                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                                                    <div className="space-y-2">
                                                        <Label htmlFor="fullName">Full Name <span className="text-destructive">*</span></Label>
                                                        <Input
                                                            id="fullName"
                                                            placeholder="John Doe"
                                                            value={formData.full_name}
                                                            onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                                                        />
                                                    </div>
                                                    <div className="space-y-2">
                                                        <Label>Gender</Label>
                                                        <Select
                                                            value={formData.gender}
                                                            onValueChange={(val) => setFormData({ ...formData, gender: val })}
                                                        >
                                                            <SelectTrigger>
                                                                <SelectValue placeholder="Select gender" />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                <SelectItem value="Male">Male</SelectItem>
                                                                <SelectItem value="Female">Female</SelectItem>
                                                                <SelectItem value="Other">Other</SelectItem>
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                </div>

                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                                                    <div className="space-y-2">
                                                        <Label htmlFor="email">Email Address</Label>
                                                        <Input
                                                            id="email"
                                                            type="email"
                                                            placeholder="john@email.com"
                                                            value={formData.email}
                                                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                                        />
                                                    </div>
                                                    <div className="space-y-2">
                                                        <Label htmlFor="phone">Phone Number</Label>
                                                        <Input
                                                            id="phone"
                                                            placeholder="+91 98765 43210"
                                                            value={formData.phone}
                                                            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                                                        />
                                                    </div>
                                                </div>

                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                                                    <div className="space-y-2">
                                                        <Label>Membership Plan <span className="text-destructive">*</span></Label>
                                                        <Select
                                                            value={formData.membership_plan_id}
                                                            onValueChange={(val) => setFormData({ ...formData, membership_plan_id: val })}
                                                        >
                                                            <SelectTrigger className="w-full">
                                                                <SelectValue placeholder="Select plan" />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                {plans.map((plan) => (
                                                                    <SelectItem key={plan.id} value={plan.id.toString()}>
                                                                        {plan.name} - ₹{plan.price}
                                                                    </SelectItem>
                                                                ))}
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                    <div className="space-y-2">
                                                        <Label htmlFor="joinDate">Join Date</Label>
                                                        <Input
                                                            id="joinDate"
                                                            type="date"
                                                            value={formData.join_date}
                                                            onChange={(e) => setFormData({ ...formData, join_date: e.target.value })}
                                                        />
                                                    </div>
                                                </div>

                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                                                    <div className="space-y-2">
                                                        <Label>Assigned Staff</Label>
                                                        {!isOwnerOrSuperAdmin && editingMember && editingMember.assigned_staff_id && editingMember.assigned_staff_id.toString() !== role?.staff_id?.toString() ? (
                                                            <div className="py-2 px-3 rounded-md bg-muted text-sm font-medium border border-input min-h-[40px] flex items-center">
                                                                {getAssignedStaffDisplayText()}
                                                            </div>
                                                        ) : (
                                                            <Select
                                                                value={formData.assigned_staff_id}
                                                                onValueChange={(val) => setFormData({ ...formData, assigned_staff_id: val })}
                                                            >
                                                                <SelectTrigger>
                                                                    <SelectValue placeholder="Select Staff" />
                                                                </SelectTrigger>
                                                                <SelectContent>
                                                                    <SelectItem value="none">No Assigned Staff</SelectItem>
                                                                    {getDropdownStaffOptions().map((staff) => {
                                                                        const roleName = staff.gym_roles?.name?.replace(/_/g, ' ');
                                                                        const formattedRoleName = roleName ? ` (${roleName.charAt(0).toUpperCase() + roleName.slice(1)})` : '';
                                                                        return (
                                                                            <SelectItem key={staff.id} value={staff.id.toString()}>
                                                                                {staff.full_name}{formattedRoleName}
                                                                            </SelectItem>
                                                                        );
                                                                    })}
                                                                </SelectContent>
                                                            </Select>
                                                        )}
                                                    </div>
                                                    {((role?.staff_id && formData.assigned_staff_id?.toString() === role.staff_id.toString())) && (
                                                        <div className="space-y-2">
                                                            <Label htmlFor="ptFee">PT Fee (Monthly)</Label>
                                                            <div className="relative">
                                                                <IndianRupee className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                                                <Input
                                                                    id="ptFee"
                                                                    type="number"
                                                                    className="pl-9"
                                                                    value={formData.pt_fee}
                                                                    onChange={(e) => setFormData({ ...formData, pt_fee: e.target.value })}
                                                                    placeholder="0.00"
                                                                />
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                                                    <div className="space-y-2 sm:col-span-2">
                                                        <Label>Status</Label>
                                                        <Select
                                                            value={formData.status}
                                                            onValueChange={(val: any) => setFormData({ ...formData, status: val })}
                                                        >
                                                            <SelectTrigger>
                                                                <SelectValue />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                <SelectItem value="active">Active</SelectItem>
                                                                <SelectItem value="expired">Expired</SelectItem>
                                                                <SelectItem value="paused">Paused</SelectItem>
                                                                <SelectItem value="cancelled">Cancelled</SelectItem>
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 sm:gap-3 p-6 border-t bg-muted/50 shrink-0">
                                            <Button variant="outline" className="w-full sm:w-auto" onClick={() => setDialogOpen(false)} disabled={submitting}>
                                                Cancel
                                            </Button>
                                            <Button className="gradient-primary w-full sm:w-auto" onClick={handleSubmit} disabled={submitting}>
                                                {submitting ? (
                                                    <>
                                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                        {editingMember ? "Updating..." : "Registering..."}
                                                    </>
                                                ) : (
                                                    editingMember ? "Update Member" : "Register Member"
                                                )}
                                            </Button>
                                        </div>
                                    </DialogContent>
                                </Dialog>
                            )}
                        </div>

                        {/* Renewal Dialog */}
                        <Dialog open={renewDialogOpen} onOpenChange={setRenewDialogOpen}>
                            <DialogContent className="sm:max-w-[400px]">
                                <DialogHeader>
                                    <DialogTitle>Renew Membership</DialogTitle>
                                </DialogHeader>
                                <div className="space-y-4 py-4">
                                    <div className="space-y-2">
                                        <Label>Member</Label>
                                        <div className="font-medium">{renewingMember?.full_name}</div>
                                    </div>
                                    {renewingMember?.pt_fee && (renewingMember.assigned_staff_id?.toString() === role?.staff_id?.toString()) ? (
                                        <div className="space-y-2">
                                            <Label>Renewal Option</Label>
                                            <Select
                                                value={renewalType}
                                                onValueChange={(val: "both" | "plan" | "pt") => setRenewalType(val)}
                                            >
                                                <SelectTrigger>
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="both">Membership Plan & PT Fee (₹{renewingMember.pt_fee})</SelectItem>
                                                    <SelectItem value="plan">Membership Plan Only</SelectItem>
                                                    <SelectItem value="pt">PT Fee Only (₹{renewingMember.pt_fee})</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    ) : null}
                                    <div className="space-y-2">
                                        <Label>Select Plan</Label>
                                        <Select
                                            disabled={renewalType === "pt"}
                                            value={renewalType === "pt" ? "" : renewFormData.plan_id}
                                            onValueChange={(val) => setRenewFormData({ ...renewFormData, plan_id: val })}
                                        >
                                            <SelectTrigger>
                                                <SelectValue placeholder={renewalType === "pt" ? "PT-Only renewal selected" : "Select plan"} />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {plans.map((plan) => (
                                                    <SelectItem key={plan.id} value={plan.id.toString()}>
                                                        {plan.name} - ₹{plan.price} ({plan.duration_value} {plan.duration_unit})
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Start Date</Label>
                                        <Input
                                            type="date"
                                            value={renewFormData.start_date}
                                            onChange={(e) => setRenewFormData({ ...renewFormData, start_date: e.target.value })}
                                        />
                                    </div>
                                </div>
                                <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 sm:gap-3 mt-6">
                                    <Button variant="outline" className="w-full sm:w-auto" onClick={() => setRenewDialogOpen(false)}>Cancel</Button>
                                    <Button className="gradient-primary w-full sm:w-auto" onClick={handleRenewSubmit}>
                                        Confirm Renewal
                                    </Button>
                                </div>
                            </DialogContent>
                        </Dialog>

                        {/* History Dialog */}
                        <Dialog open={historyDialogOpen} onOpenChange={setHistoryDialogOpen}>
                            <DialogContent className="sm:max-w-[700px] max-h-[92vh] flex flex-col">
                                <DialogHeader className="shrink-0">
                                    <DialogTitle>Membership History - {viewingMember?.full_name}</DialogTitle>
                                </DialogHeader>
                                <div className="mt-4 flex-1 overflow-y-auto min-h-0 pr-1">
                                    {historyLoading ? (
                                        <div className="flex justify-center p-8">
                                            <Loader2 className="h-8 w-8 animate-spin text-primary" />
                                        </div>
                                    ) : memberHistory.length === 0 ? (
                                        <div className="text-center p-8 text-muted-foreground">
                                            No history found for this member.
                                        </div>
                                    ) : (
                                        <div className="overflow-x-auto scrollbar-none">
                                            <Table>
                                                <TableHeader>
                                                    <TableRow>
                                                        <TableHead className="whitespace-nowrap">Plan</TableHead>
                                                        <TableHead className="whitespace-nowrap">Start Date</TableHead>
                                                        <TableHead className="whitespace-nowrap">End Date</TableHead>
                                                        <TableHead className="whitespace-nowrap">Renewed At</TableHead>
                                                        <TableHead className="whitespace-nowrap">Payment Status</TableHead>
                                                        <TableHead className="whitespace-nowrap">Status</TableHead>
                                                        <TableHead className="text-right whitespace-nowrap">Action</TableHead>
                                                    </TableRow>
                                                </TableHeader>
                                                <TableBody>
                                                    {memberHistory.map((history) => {
                                                        const payment = history.gym_membership_payments?.[0];
                                                        return (
                                                            <TableRow key={history.id}>
                                                                <TableCell className="font-medium whitespace-nowrap">
                                                                    {history.gym_membership_plans?.name || "Unknown Plan"}
                                                                </TableCell>
                                                                <TableCell className="whitespace-nowrap">{history.start_date}</TableCell>
                                                                <TableCell className="whitespace-nowrap">{history.end_date}</TableCell>
                                                                <TableCell className="whitespace-nowrap">
                                                                    {history.renewed_at ? format(new Date(history.renewed_at), "MMM d, yyyy") : "-"}
                                                                </TableCell>
                                                                <TableCell className="whitespace-nowrap">
                                                                    {payment ? (
                                                                        <div className="flex flex-col gap-1.5">
                                                                            {payment.payment_status === 'paid' && (
                                                                                <Badge variant="outline" className="w-fit bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-800">
                                                                                    <CheckCircle className="w-3 h-3 mr-1" /> Paid
                                                                                </Badge>
                                                                            )}
                                                                            {payment.payment_status === 'partial' && (
                                                                                <Badge variant="outline" className="w-fit bg-yellow-50 text-yellow-700 border-yellow-200 dark:bg-yellow-500/10 dark:text-yellow-400 dark:border-yellow-800">
                                                                                    <Clock className="w-3 h-3 mr-1" /> Partial
                                                                                </Badge>
                                                                            )}
                                                                            {payment.payment_status === 'unpaid' && (
                                                                                <Badge variant="outline" className="w-fit bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-400 dark:border-red-800">
                                                                                    <AlertCircle className="w-3 h-3 mr-1" /> Unpaid
                                                                                </Badge>
                                                                            )}
                                                                            <span className="text-xs text-muted-foreground font-medium">
                                                                                ₹{payment.paid_amount} <span className="text-muted-foreground/60">/</span> ₹{payment.total_amount}
                                                                            </span>
                                                                        </div>
                                                                    ) : (
                                                                        <span className="text-muted-foreground text-sm">-</span>
                                                                    )}
                                                                </TableCell>
                                                                <TableCell className="whitespace-nowrap">
                                                                    <Badge variant={differenceInCalendarDays(new Date(history.end_date), new Date()) < 0 ? "secondary" : "default"}>
                                                                        {differenceInCalendarDays(new Date(history.end_date), new Date()) < 0 ? "Expired" : "Active"}
                                                                    </Badge>
                                                                </TableCell>
                                                                <TableCell className="text-right whitespace-nowrap">
                                                                    {(payment && (payment.payment_status === 'unpaid' || payment.payment_status === 'partial')) ? (
                                                                        <Button
                                                                            size="sm"
                                                                            variant="outline"
                                                                            className="h-7 text-xs"
                                                                            onClick={() => {
                                                                                if (viewingMember) {
                                                                                    setSelectedPaymentMember({
                                                                                        ...payment,
                                                                                        gym_members: viewingMember
                                                                                    } as any);
                                                                                    setRecordPaymentOpen(true);
                                                                                }
                                                                            }}
                                                                        >
                                                                            Pay
                                                                        </Button>
                                                                    ) : (payment && payment.payment_status === 'paid') ? (
                                                                        <div className="flex items-center justify-end text-emerald-600 text-xs font-medium opacity-80 gap-1 pr-2">
                                                                            <CheckCircle className="h-3.5 w-3.5" />
                                                                            Done
                                                                        </div>
                                                                    ) : null}
                                                                </TableCell>
                                                            </TableRow>
                                                        );
                                                    })}
                                                </TableBody>
                                            </Table>
                                        </div>
                                    )}
                                </div>
                            </DialogContent>
                        </Dialog>
                    </div>

                    {/* Member Statistics Grid (Interactive Shortcuts) */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-4 mb-4">
                        <div
                            onClick={() => {
                                setStatusFilter("all");
                                setPaymentFilter("all");
                                setCurrentPage(1);
                            }}
                            className={cn(
                                "cursor-pointer rounded-xl transition-all",
                                statusFilter === "all" && paymentFilter === "all" ? "ring-2 ring-primary ring-offset-2" : "hover:opacity-90"
                            )}
                            title="Click to view all members"
                        >
                            <StatCard
                                title="Total Members"
                                value={totalMembersCount}
                                change="All registered members"
                                changeType="neutral"
                                icon={Users}
                                iconClassName="gradient-primary"
                                loading={loading}
                            />
                        </div>
                        <div
                            onClick={() => {
                                setStatusFilter("active");
                                setPaymentFilter("all");
                                setCurrentPage(1);
                            }}
                            className={cn(
                                "cursor-pointer rounded-xl transition-all",
                                statusFilter === "active" ? "ring-2 ring-emerald-500 ring-offset-2" : "hover:opacity-90"
                            )}
                            title="Click to filter active members"
                        >
                            <StatCard
                                title="Active Members"
                                value={activeMembersCount}
                                change="Active membership status"
                                changeType="positive"
                                icon={UserCheck}
                                iconClassName="bg-success"
                                loading={loading}
                            />
                        </div>
                        <div
                            onClick={() => {
                                setStatusFilter("expired");
                                setPaymentFilter("all");
                                setCurrentPage(1);
                            }}
                            className={cn(
                                "cursor-pointer rounded-xl transition-all",
                                statusFilter === "expired" ? "ring-2 ring-rose-500 ring-offset-2" : "hover:opacity-90"
                            )}
                            title="Click to filter expired members"
                        >
                            <StatCard
                                title="Expired Members"
                                value={expiredMembersCount}
                                change="Memberships requiring renewal"
                                changeType="negative"
                                icon={UserX}
                                iconClassName="bg-destructive"
                                loading={loading}
                            />
                        </div>
                        <div
                            onClick={() => {
                                setPaymentFilter("due");
                                setStatusFilter("all");
                                setCurrentPage(1);
                            }}
                            className={cn(
                                "cursor-pointer rounded-xl transition-all",
                                paymentFilter === "due" ? "ring-2 ring-amber-500 ring-offset-2" : "hover:opacity-90"
                            )}
                            title="Click to filter members with pending dues"
                        >
                            <StatCard
                                title="Pending Dues"
                                value={`₹${pendingDuesTotal.toLocaleString()}`}
                                change="Outstanding member payments"
                                changeType={pendingDuesTotal > 0 ? "negative" : "neutral"}
                                icon={IndianRupee}
                                iconClassName="bg-warning"
                                loading={loading}
                            />
                        </div>
                    </div>

                    {/* General Required Filters Toolbar Card */}
                    <Card className="mb-4 border border-border/80 shadow-sm">
                        <CardContent className="p-3.5 sm:p-4 space-y-3">
                            {/* Filter Dropdown Selectors */}
                            <div className={cn(
                                "grid grid-cols-2 sm:grid-cols-3 gap-2.5 items-center",
                                activeFilterCount > 0 ? "lg:grid-cols-5" : "lg:grid-cols-4"
                            )}>
                                {/* Membership Status Filter (with Payment Due) */}
                                <Select
                                    value={statusFilter}
                                    onValueChange={(val) => {
                                        setStatusFilter(val);
                                        setPaymentFilter("all");
                                        setCurrentPage(1);
                                    }}
                                >
                                    <SelectTrigger className="h-9 text-xs">
                                        <SelectValue placeholder="All Statuses" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All Statuses</SelectItem>
                                        <SelectItem value="active">Active Members</SelectItem>
                                        <SelectItem value="due">Payment Due</SelectItem>
                                        <SelectItem value="expiring_soon">Expiring Soon (≤ 7 Days)</SelectItem>
                                        <SelectItem value="expired">Expired Members</SelectItem>
                                    </SelectContent>
                                </Select>

                                {/* Plan Filter */}
                                <Select
                                    value={planFilter}
                                    onValueChange={(val) => {
                                        setPlanFilter(val);
                                        setCurrentPage(1);
                                    }}
                                >
                                    <SelectTrigger className="h-9 text-xs">
                                        <SelectValue placeholder="All Plans" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All Plans</SelectItem>
                                        {plans.map((p) => (
                                            <SelectItem key={p.id} value={String(p.id)}>
                                                {p.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>

                                {/* Staff / Trainer Filter */}
                                <Select
                                    value={staffFilter}
                                    onValueChange={(val) => {
                                        setStaffFilter(val);
                                        setCurrentPage(1);
                                    }}
                                >
                                    <SelectTrigger className="h-9 text-xs">
                                        <SelectValue placeholder="All Staff / Trainers" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All Staff / Trainers</SelectItem>
                                        <SelectItem value="unassigned">No Assigned Staff</SelectItem>
                                        {staffList.map((s) => (
                                            <SelectItem key={s.id} value={String(s.id)}>
                                                {s.full_name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>

                                {/* Gender Filter */}
                                <Select
                                    value={genderFilter}
                                    onValueChange={(val) => {
                                        setGenderFilter(val);
                                        setCurrentPage(1);
                                    }}
                                >
                                    <SelectTrigger className="h-9 text-xs">
                                        <SelectValue placeholder="All Genders" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All Genders</SelectItem>
                                        <SelectItem value="male">Male</SelectItem>
                                        <SelectItem value="female">Female</SelectItem>
                                        <SelectItem value="other">Other</SelectItem>
                                    </SelectContent>
                                </Select>

                                {/* Reset Filters Button */}
                                {activeFilterCount > 0 && (
                                    <div className="flex items-center justify-end">
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            onClick={handleClearAllFilters}
                                            className="h-9 px-3 text-xs w-full text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 gap-1.5 transition-colors font-medium border border-rose-500/20"
                                        >
                                            <RotateCcw className="h-3.5 w-3.5" />
                                            Reset Filters ({activeFilterCount})
                                        </Button>
                                    </div>
                                )}
                            </div>

                            {/* Active Filter Badges */}
                            {activeFilterCount > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5 pt-2 text-xs text-muted-foreground border-t border-border/40">
                                    <span className="font-semibold text-foreground text-[11px] mr-1">Active:</span>
                                    {searchQuery && (
                                        <Badge variant="secondary" className="text-[11px] gap-1 font-normal pl-2 pr-1 py-0.5">
                                            Search: "{searchQuery}"
                                            <button type="button" onClick={() => setSearchQuery("")} className="hover:bg-muted-foreground/20 rounded-full p-0.5">
                                                <X className="h-3 w-3" />
                                            </button>
                                        </Badge>
                                    )}
                                    {statusFilter !== "all" && (
                                        <Badge variant="secondary" className="text-[11px] gap-1 font-normal pl-2 pr-1 py-0.5">
                                            Status: {
                                                statusFilter === "expiring_soon"
                                                    ? "Expiring Soon (≤ 7d)"
                                                    : statusFilter === "due"
                                                        ? "Payment Due"
                                                        : statusFilter.charAt(0).toUpperCase() + statusFilter.slice(1)
                                            }
                                            <button type="button" onClick={() => setStatusFilter("all")} className="hover:bg-muted-foreground/20 rounded-full p-0.5">
                                                <X className="h-3 w-3" />
                                            </button>
                                        </Badge>
                                    )}
                                    {planFilter !== "all" && (
                                        <Badge variant="secondary" className="text-[11px] gap-1 font-normal pl-2 pr-1 py-0.5">
                                            Plan: {plans.find(p => String(p.id) === planFilter)?.name || planFilter}
                                            <button type="button" onClick={() => setPlanFilter("all")} className="hover:bg-muted-foreground/20 rounded-full p-0.5">
                                                <X className="h-3 w-3" />
                                            </button>
                                        </Badge>
                                    )}
                                    {staffFilter !== "all" && (
                                        <Badge variant="secondary" className="text-[11px] gap-1 font-normal pl-2 pr-1 py-0.5">
                                            Staff: {staffFilter === "unassigned" ? "Unassigned" : staffList.find(s => String(s.id) === staffFilter)?.full_name || staffFilter}
                                            <button type="button" onClick={() => setStaffFilter("all")} className="hover:bg-muted-foreground/20 rounded-full p-0.5">
                                                <X className="h-3 w-3" />
                                            </button>
                                        </Badge>
                                    )}
                                    {genderFilter !== "all" && (
                                        <Badge variant="secondary" className="text-[11px] gap-1 font-normal pl-2 pr-1 py-0.5">
                                            Gender: {genderFilter.charAt(0).toUpperCase() + genderFilter.slice(1)}
                                            <button type="button" onClick={() => setGenderFilter("all")} className="hover:bg-muted-foreground/20 rounded-full p-0.5">
                                                <X className="h-3 w-3" />
                                            </button>
                                        </Badge>
                                    )}
                                    <span className="text-[11px] ml-auto">
                                        Showing <strong className="text-foreground">{filteredMembers.length}</strong> of {totalMembersCount} members
                                    </span>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <Card className="overflow-hidden">
                        <CardContent className="p-0">
                            {/* Desktop Table View */}
                            <div className="hidden md:block overflow-x-auto scrollbar-none">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead className="whitespace-nowrap">Member</TableHead>
                                            <TableHead className="whitespace-nowrap">Contact</TableHead>
                                            <TableHead className="whitespace-nowrap">Plan</TableHead>
                                            <TableHead className="whitespace-nowrap">Expiry</TableHead>
                                            <TableHead className="whitespace-nowrap">Staff</TableHead>
                                            <TableHead className="whitespace-nowrap">Payment</TableHead>
                                            <TableHead className="whitespace-nowrap">Status</TableHead>
                                            <TableHead className="text-right whitespace-nowrap">Action</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {filteredMembers.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                                                    <div className="flex flex-col items-center justify-center gap-2">
                                                        <p className="font-medium text-foreground">No members found matching the selected filters.</p>
                                                        {activeFilterCount > 0 && (
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                onClick={handleClearAllFilters}
                                                                className="h-8 text-xs gap-1.5"
                                                            >
                                                                <RotateCcw className="h-3.5 w-3.5" />
                                                                Reset Filters
                                                            </Button>
                                                        )}
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            paginatedMembers.map((member) => {
                                                const isMemberPaused = member.is_active === false || member.status === 'paused';
                                                return (
                                                    <TableRow
                                                        key={member.id}
                                                        className="hover:bg-muted/50 transition-colors animate-fade-in cursor-pointer"
                                                        onClick={() => navigate(`/members/${member.id}`)}
                                                    >
                                                        <TableCell className="whitespace-nowrap">
                                                            <div className="flex items-center gap-3">
                                                                <Avatar className="h-10 w-10">
                                                                    <AvatarImage src={member.image_url || undefined} />
                                                                    <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                                                                        {member.full_name.substring(0, 2).toUpperCase()}
                                                                    </AvatarFallback>
                                                                </Avatar>
                                                                <div className="font-semibold">{member.full_name}</div>
                                                            </div>
                                                        </TableCell>

                                                        <TableCell className="whitespace-nowrap">
                                                            <div className="flex flex-col gap-1 text-sm text-muted-foreground">
                                                                {member.email && (
                                                                    <span className="flex items-center gap-1">
                                                                        <Mail className="h-3.5 w-3.5" />
                                                                        {member.email}
                                                                    </span>
                                                                )}
                                                                {member.phone ? (
                                                                    <span className="flex items-center gap-1">
                                                                        <Phone className="h-3.5 w-3.5" />
                                                                        {member.phone}
                                                                    </span>
                                                                ) : (
                                                                    <span className="flex items-center gap-1 text-muted-foreground/50">
                                                                        <Phone className="h-3.5 w-3.5 opacity-50" />
                                                                        -
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </TableCell>

                                                        <TableCell className="whitespace-nowrap">
                                                            <div className="flex flex-col gap-1 text-sm text-muted-foreground">
                                                                {member.gym_membership_plans ? (
                                                                    <span className="flex items-center gap-1">
                                                                        <Calendar className="h-3.5 w-3.5" />
                                                                        {member.gym_membership_plans.name}
                                                                    </span>
                                                                ) : (
                                                                    <span className="text-muted-foreground">-</span>
                                                                )}
                                                            </div>
                                                        </TableCell>

                                                        <TableCell className="whitespace-nowrap">
                                                            <div className="flex flex-col gap-1 text-sm text-muted-foreground">
                                                                {member.expiry_date ? (
                                                                    <span className="flex items-center gap-1">
                                                                        <Clock className="h-3.5 w-3.5" />
                                                                        {member.expiry_date}
                                                                    </span>
                                                                ) : (
                                                                    <span className="text-muted-foreground">-</span>
                                                                )}
                                                            </div>
                                                        </TableCell>

                                                        <TableCell className="whitespace-nowrap">
                                                            <div className="flex flex-col gap-1">
                                                                {member.gym_staff ? (
                                                                    <span className="flex items-center gap-1 text-primary text-sm font-medium">
                                                                        <User className="h-3.5 w-3.5" />
                                                                        {member.gym_staff.full_name}
                                                                    </span>
                                                                ) : (
                                                                    <span className="text-muted-foreground text-sm">-</span>
                                                                )}
                                                                {member.pt_fee && member.pt_fee > 0 && (member.assigned_staff_id?.toString() === role?.staff_id?.toString()) ? (
                                                                    <div className="flex flex-col gap-1 mt-1">
                                                                        <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                                                                            <IndianRupee className="h-2.5 w-2.5" />
                                                                            PT Fee: ₹{member.pt_fee}
                                                                        </span>
                                                                        {(() => {
                                                                            const ptPayment = member.gym_membership_payments?.find(p =>
                                                                                p.remarks === 'Personal Training Fee' &&
                                                                                p.payment_status !== 'paid'
                                                                            );
                                                                            if (ptPayment) {
                                                                                return (
                                                                                    <Button
                                                                                        size="sm"
                                                                                        variant="outline"
                                                                                        className="h-6 text-[10px] w-fit px-2 border-primary/30 text-primary hover:bg-primary/5"
                                                                                        onClick={(e) => {
                                                                                            if (isGymInactive || isMemberPaused) {
                                                                                                e.preventDefault();
                                                                                                return;
                                                                                            }
                                                                                            e.stopPropagation();
                                                                                            setSelectedPaymentMember({ ...ptPayment, gym_members: member } as any);
                                                                                            setRecordPaymentOpen(true);
                                                                                        }}
                                                                                        disabled={isGymInactive || isMemberPaused}
                                                                                    >
                                                                                        Pay PT Fee
                                                                                    </Button>
                                                                                );
                                                                            }
                                                                            return null;
                                                                        })()}
                                                                    </div>
                                                                ) : null}
                                                            </div>
                                                        </TableCell>

                                                        <TableCell className="whitespace-nowrap">
                                                            <div className="flex flex-col items-start gap-1">
                                                                {(() => {
                                                                    const allPayments = member.gym_membership_payments || [];
                                                                    const visibleAllPayments = allPayments.filter(p => {
                                                                        if (p.remarks === 'Personal Training Fee') {
                                                                            return !!(member.assigned_staff_id?.toString() === role?.staff_id?.toString());
                                                                        }
                                                                        return true;
                                                                    });
                                                                    // 1. Identify "Current" Payments (linked to latest history)
                                                                    const sortedHistory = member.gym_membership_history?.slice().sort((a, b) => b.id - a.id) || [];
                                                                    const latestHistory = sortedHistory[0];

                                                                    const currentPayments = visibleAllPayments.filter(p => p.membership_history_id === latestHistory?.id);

                                                                    const badges = [];

                                                                    // 1. Current/Latest Payments Status
                                                                    if (currentPayments.length > 0) {
                                                                        currentPayments.forEach((payment, idx) => {
                                                                            let colorClass = "bg-secondary text-secondary-foreground";
                                                                            if (payment.payment_status === 'paid') colorClass = "text-success bg-success/10 border-success/20";
                                                                            if (payment.payment_status === 'partial') colorClass = "text-warning bg-warning/10 border-warning/20";
                                                                            if (payment.payment_status === 'unpaid') colorClass = "text-destructive bg-destructive/10 border-destructive/20";

                                                                            badges.push(
                                                                                <span key={`current-${payment.id}`} className="flex items-center">
                                                                                    <Badge variant="outline" className={`h-5 text-[10px] px-1.5 ${colorClass}`}>
                                                                                        {(() => {
                                                                                            const displayRemarks = normalizePaymentRemarks(payment.remarks);
                                                                                            return displayRemarks ? `${displayRemarks}: ` : "";
                                                                                        })()}
                                                                                        {payment.payment_status.toUpperCase()}
                                                                                        {payment.payment_status !== 'paid' && ` (₹${payment.due_amount})`}
                                                                                    </Badge>
                                                                                </span>
                                                                            );
                                                                        });
                                                                    } else if (latestHistory && latestHistory.payment_status) {
                                                                        // Fallback to history status if payment record missing
                                                                        let colorClass = "bg-secondary text-secondary-foreground";
                                                                        if (latestHistory.payment_status === 'paid') colorClass = "text-success bg-success/10 border-success/20";
                                                                        if (latestHistory.payment_status === 'partial') colorClass = "text-warning bg-warning/10 border-warning/20";
                                                                        if (latestHistory.payment_status === 'unpaid') colorClass = "text-destructive bg-destructive/10 border-destructive/20";

                                                                        badges.push(
                                                                            <span key="history-status" className="flex items-center">
                                                                                <Badge variant="outline" className={`h-5 text-[10px] px-1.5 ${colorClass}`}>
                                                                                    {latestHistory.payment_status.toUpperCase()}
                                                                                </Badge>
                                                                            </span>
                                                                        );
                                                                    }

                                                                    // 2. Check for Previous Unpaid/Partial Payments
                                                                    const previousUnpaid = visibleAllPayments.filter(p =>
                                                                        !currentPayments.some(cp => cp.id === p.id) &&
                                                                        (p.payment_status === 'unpaid' || p.payment_status === 'partial')
                                                                    );

                                                                    if (previousUnpaid.length > 0) {
                                                                        const totalPreviousDue = previousUnpaid.reduce((sum, p) => sum + (p.due_amount || 0), 0);

                                                                        badges.push(
                                                                            <span key="previous-dues" className="flex items-center">
                                                                                <Badge variant="outline" className="h-5 text-[10px] px-1.5 text-destructive bg-destructive/10 border-destructive/20 border-dashed">
                                                                                    PREVIOUS DUE (₹{totalPreviousDue})
                                                                                </Badge>
                                                                            </span>
                                                                        );
                                                                    }

                                                                    return badges;
                                                                })()}
                                                            </div>
                                                        </TableCell>

                                                        <TableCell className="whitespace-nowrap">
                                                            {(() => {
                                                                const status = getMemberStatusDisplay(member);
                                                                return <Badge
                                                                    variant={status.variant as "default" | "secondary" | "destructive" | "outline"}
                                                                    className={status.className}
                                                                >
                                                                    {status.label}
                                                                </Badge>
                                                                    ;
                                                            })()}
                                                        </TableCell>

                                                        <TableCell className="text-right whitespace-nowrap">
                                                            <div className="flex justify-end items-center gap-2">
                                                                {hasPermission('edit_members') && (
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="icon"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            handleOpenDialog(member);
                                                                        }}
                                                                        disabled={isGymInactive || isMemberPaused}
                                                                        title="Edit Member"
                                                                    >
                                                                        <Edit className="h-4 w-4" />
                                                                    </Button>
                                                                )}
                                                                {hasPermission('delete_members') && (
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="icon"
                                                                        className="text-destructive hover:bg-destructive/10"
                                                                        onClick={(e) => {
                                                                            if (isGymInactive || isMemberPaused) {
                                                                                e.preventDefault();
                                                                                return;
                                                                            }
                                                                            e.stopPropagation();
                                                                            handleDelete(member.id);
                                                                        }}
                                                                        disabled={isGymInactive || isMemberPaused}
                                                                        title="Delete Member"
                                                                    >
                                                                        <Trash2 className="h-4 w-4" />
                                                                    </Button>
                                                                )}
                                                                <DropdownMenu>
                                                                    <DropdownMenuTrigger asChild>
                                                                        <Button variant="ghost" size="icon" onClick={(e) => e.stopPropagation()}>
                                                                            <MoreHorizontal className="h-4 w-4" />
                                                                        </Button>
                                                                    </DropdownMenuTrigger>
                                                                    <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                                                                        {hasPermission('view_membership_history') && (
                                                                            <DropdownMenuItem onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                handleViewHistory(member);
                                                                            }}>
                                                                                <Eye className="h-4 w-4 mr-2" />
                                                                                View History
                                                                            </DropdownMenuItem>
                                                                        )}
                                                                        {hasPermission('edit_members') && (
                                                                            <DropdownMenuItem
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    handleOpenAssignStaff(member);
                                                                                }}
                                                                                disabled={isGymInactive || isMemberPaused}
                                                                            >
                                                                                <User className="h-4 w-4 mr-2" />
                                                                                Assign Staff
                                                                            </DropdownMenuItem>
                                                                        )}
                                                                        {hasPermission('renew_membership') && (
                                                                            <DropdownMenuItem
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    handleOpenRenewDialog(member);
                                                                                }}
                                                                                disabled={isGymInactive || isMemberPaused}
                                                                            >
                                                                                <RefreshCw className="h-4 w-4 mr-2" />
                                                                                Renew
                                                                            </DropdownMenuItem>
                                                                        )}
                                                                        {/* Payment Action */}
                                                                        {(hasPermission('add_payments') || (member.assigned_staff_id && member.assigned_staff_id.toString() === role?.staff_id?.toString())) && (() => {
                                                                            const actions = [];
                                                                            // 1. Existing Payments that need attention
                                                                            // Get ALL payments for this member
                                                                            const allPayments = (member.gym_membership_payments || []);
                                                                            const visibleAllPayments = allPayments.filter(p => {
                                                                                if (p.remarks === 'Personal Training Fee') {
                                                                                    return !!(member.assigned_staff_id?.toString() === role?.staff_id?.toString());
                                                                                }
                                                                                return true;
                                                                            });

                                                                            // Filter for unpaid or partial
                                                                            const outstandingPayments = visibleAllPayments.filter(p => p.payment_status !== 'paid');

                                                                            // Sort: Most recent first
                                                                            outstandingPayments.sort((a, b) => new Date(b.created_at || '').getTime() - new Date(a.created_at || '').getTime());

                                                                            // Find the active or most recent history to identify which one is "Current"
                                                                            const sortedHistory = member.gym_membership_history?.slice().sort((a, b) => b.id - a.id) || [];
                                                                            const latestHistory = sortedHistory[0];

                                                                            // Render actions for existing payments
                                                                            outstandingPayments.forEach(payment => {
                                                                                const isLatest = !!(latestHistory && payment.membership_history_id === latestHistory.id);
                                                                                const label = getPaymentActionLabel(payment.remarks, isLatest);

                                                                                actions.push(
                                                                                    <DropdownMenuItem
                                                                                        key={`pay-${payment.id}`}
                                                                                        onClick={(e) => {
                                                                                            e.stopPropagation();
                                                                                            const paymentWithMember = { ...payment, gym_members: member };
                                                                                            setSelectedPaymentMember(paymentWithMember as any);
                                                                                            setRecordPaymentOpen(true);
                                                                                        }}
                                                                                        disabled={isGymInactive || isMemberPaused}
                                                                                    >
                                                                                        <IndianRupee className="h-4 w-4 mr-2" />
                                                                                        {label} (₹{payment.due_amount})
                                                                                    </DropdownMenuItem>
                                                                                );
                                                                            });

                                                                            // 2. Missing Invoices (History exists as unpaid/partial, but no payment record)
                                                                            // This happens if a user deleted the payment record manually but history remains
                                                                            const paidHistoryIds = allPayments.map(p => p.membership_history_id);

                                                                            // Find histories that are unpaid/partial but NOT in the payments list
                                                                            const orphanHistories = sortedHistory.filter(h =>
                                                                                (h.payment_status === 'unpaid' || h.payment_status === 'partial') &&
                                                                                !paidHistoryIds.includes(h.id)
                                                                            );

                                                                            orphanHistories.forEach(history => {
                                                                                const isLatest = history.id === latestHistory?.id;
                                                                                const label = isLatest ? "Regenerate Invoice" : "Regenerate Past Invoice";

                                                                                actions.push(
                                                                                    <DropdownMenuItem
                                                                                        key={`regen-${history.id}`}
                                                                                        onClick={async (e) => {
                                                                                            e.stopPropagation();
                                                                                            try {
                                                                                                // Find plan details to get price
                                                                                                const plan = plans.find(p => p.id === history.plan_id);
                                                                                                if (!plan) {
                                                                                                    toast.error("Plan details not found, cannot regenerate invoice.");
                                                                                                    return;
                                                                                                }

                                                                                                const loadingToast = toast.loading("Regenerating invoice...");

                                                                                                // Create new Payment Record
                                                                                                const { data: newPayment, error } = await supabase
                                                                                                    .from("gym_membership_payments")
                                                                                                    .insert({
                                                                                                        membership_history_id: history.id,
                                                                                                        member_id: member.id,
                                                                                                        gym_id: gymId,
                                                                                                        total_amount: plan.price,
                                                                                                        paid_amount: 0,
                                                                                                        due_amount: plan.price,
                                                                                                        payment_status: 'unpaid',
                                                                                                        billing_date: new Date().toISOString()
                                                                                                    })
                                                                                                    .select()
                                                                                                    .single();

                                                                                                if (error) throw error;

                                                                                                toast.dismiss(loadingToast);
                                                                                                toast.success("Invoice regenerated");

                                                                                                // Refresh list then open dialog
                                                                                                await fetchMembers();

                                                                                                const paymentWithMember = { ...newPayment, gym_members: member };
                                                                                                setSelectedPaymentMember(paymentWithMember as any);
                                                                                                setRecordPaymentOpen(true);

                                                                                            } catch (err: any) {
                                                                                                toast.error("Failed to regenerate invoice: " + err.message);
                                                                                            }
                                                                                        }}
                                                                                        disabled={isGymInactive || isMemberPaused}
                                                                                    >
                                                                                        <IndianRupee className="h-4 w-4 mr-2" />
                                                                                        {label}
                                                                                    </DropdownMenuItem>
                                                                                );
                                                                            });

                                                                            return actions;
                                                                        })()}

                                                                    </DropdownMenuContent>
                                                                </DropdownMenu>
                                                            </div>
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
                                {filteredMembers.length === 0 ? (
                                    <div className="p-6 text-center text-muted-foreground flex flex-col items-center justify-center gap-2 bg-card rounded-xl border border-border">
                                        <p className="font-medium text-foreground">No members found matching the selected filters.</p>
                                        {activeFilterCount > 0 && (
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={handleClearAllFilters}
                                                className="h-8 text-xs gap-1.5"
                                            >
                                                <RotateCcw className="h-3.5 w-3.5" />
                                                Reset Filters
                                            </Button>
                                        )}
                                    </div>
                                ) : (
                                    paginatedMembers.map((member) => {
                                        const isMemberPaused = member.is_active === false || member.status === 'paused';
                                        const status = getMemberStatusDisplay(member);

                                        // Payment calculations
                                        const allPayments = member.gym_membership_payments || [];
                                        const visibleAllPayments = allPayments.filter(p => {
                                            if (p.remarks === 'Personal Training Fee') {
                                                return !!(member.assigned_staff_id?.toString() === role?.staff_id?.toString());
                                            }
                                            return true;
                                        });
                                        const sortedHistory = member.gym_membership_history?.slice().sort((a, b) => b.id - a.id) || [];
                                        const latestHistory = sortedHistory[0];
                                        const currentPayments = visibleAllPayments.filter(p => p.membership_history_id === latestHistory?.id);

                                        const paymentBadges = [];
                                        if (currentPayments.length > 0) {
                                            currentPayments.forEach((payment) => {
                                                let colorClass = "bg-secondary text-secondary-foreground";
                                                if (payment.payment_status === 'paid') colorClass = "text-success bg-success/10 border-success/20";
                                                if (payment.payment_status === 'partial') colorClass = "text-warning bg-warning/10 border-warning/20";
                                                if (payment.payment_status === 'unpaid') colorClass = "text-destructive bg-destructive/10 border-destructive/20";

                                                paymentBadges.push(
                                                    <Badge key={`m-curr-${payment.id}`} variant="outline" className={`h-5 text-[10px] px-1.5 ${colorClass}`}>
                                                        {(() => {
                                                            const displayRemarks = normalizePaymentRemarks(payment.remarks);
                                                            return displayRemarks ? `${displayRemarks}: ` : "";
                                                        })()}
                                                        {payment.payment_status.toUpperCase()}
                                                        {payment.payment_status !== 'paid' && ` (₹${payment.due_amount})`}
                                                    </Badge>
                                                );
                                            });
                                        } else if (latestHistory && latestHistory.payment_status) {
                                            let colorClass = "bg-secondary text-secondary-foreground";
                                            if (latestHistory.payment_status === 'paid') colorClass = "text-success bg-success/10 border-success/20";
                                            if (latestHistory.payment_status === 'partial') colorClass = "text-warning bg-warning/10 border-warning/20";
                                            if (latestHistory.payment_status === 'unpaid') colorClass = "text-destructive bg-destructive/10 border-destructive/20";

                                            paymentBadges.push(
                                                <Badge key="m-hist-status" variant="outline" className={`h-5 text-[10px] px-1.5 ${colorClass}`}>
                                                    {latestHistory.payment_status.toUpperCase()}
                                                </Badge>
                                            );
                                        }

                                        const previousUnpaid = visibleAllPayments.filter(p =>
                                            !currentPayments.some(cp => cp.id === p.id) &&
                                            (p.payment_status === 'unpaid' || p.payment_status === 'partial')
                                        );
                                        if (previousUnpaid.length > 0) {
                                            const totalPreviousDue = previousUnpaid.reduce((sum, p) => sum + (p.due_amount || 0), 0);
                                            paymentBadges.push(
                                                <Badge key="m-prev-dues" variant="outline" className="h-5 text-[10px] px-1.5 text-destructive bg-destructive/10 border-destructive/20 border-dashed">
                                                    PREVIOUS DUE (₹{totalPreviousDue})
                                                </Badge>
                                            );
                                        }

                                        const ptPayment = member.gym_membership_payments?.find(p =>
                                            p.remarks === 'Personal Training Fee' &&
                                            p.payment_status !== 'paid'
                                        );

                                        return (
                                            <div
                                                key={member.id}
                                                className="rounded-xl border border-border bg-card p-4 space-y-3 shadow-sm hover:border-primary/30 transition-all cursor-pointer"
                                                onClick={() => navigate(`/members/${member.id}`)}
                                            >
                                                {/* Header: Member Avatar + Name + Status */}
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <Avatar className="h-10 w-10 shrink-0">
                                                            <AvatarImage src={member.image_url || undefined} />
                                                            <AvatarFallback className="bg-primary/10 text-primary font-semibold text-xs">
                                                                {member.full_name.substring(0, 2).toUpperCase()}
                                                            </AvatarFallback>
                                                        </Avatar>
                                                        <div className="min-w-0">
                                                            <div className="font-semibold text-sm truncate">{member.full_name}</div>
                                                            {member.phone && (
                                                                <div className="flex items-center gap-1 text-xs text-muted-foreground mt-0.5">
                                                                    <Phone className="h-3 w-3" />
                                                                    <span>{member.phone}</span>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <Badge
                                                        variant={status.variant as "default" | "secondary" | "destructive" | "outline"}
                                                        className={`shrink-0 ${status.className}`}
                                                    >
                                                        {status.label}
                                                    </Badge>
                                                </div>

                                                {/* Details: Plan, Expiry, Staff */}
                                                <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground bg-muted/40 p-2.5 rounded-lg">
                                                    <div>
                                                        <span className="text-[10px] uppercase font-semibold text-muted-foreground/70 block">Plan</span>
                                                        <span className="font-medium text-foreground flex items-center gap-1 mt-0.5">
                                                            <Calendar className="h-3 w-3 text-primary" />
                                                            {member.gym_membership_plans?.name || "-"}
                                                        </span>
                                                    </div>
                                                    <div>
                                                        <span className="text-[10px] uppercase font-semibold text-muted-foreground/70 block">Expiry</span>
                                                        <span className="font-medium text-foreground flex items-center gap-1 mt-0.5">
                                                            <Clock className="h-3 w-3 text-muted-foreground" />
                                                            {member.expiry_date || "-"}
                                                        </span>
                                                    </div>
                                                    {member.gym_staff && (
                                                        <div className="col-span-2 pt-1 border-t border-border/40 flex items-center justify-between">
                                                            <span className="text-[11px] flex items-center gap-1 text-primary">
                                                                <User className="h-3 w-3" />
                                                                {member.gym_staff.full_name}
                                                            </span>
                                                            {member.pt_fee && member.pt_fee > 0 && (member.assigned_staff_id?.toString() === role?.staff_id?.toString()) && (
                                                                <div className="flex items-center gap-2">
                                                                    <span className="text-[11px] text-muted-foreground flex items-center gap-0.5">
                                                                        <IndianRupee className="h-2.5 w-2.5" />
                                                                        PT: ₹{member.pt_fee}
                                                                    </span>
                                                                    {ptPayment && (
                                                                        <Button
                                                                            size="sm"
                                                                            variant="outline"
                                                                            className="h-5 text-[10px] px-1.5 border-primary/30 text-primary hover:bg-primary/5"
                                                                            onClick={(e) => {
                                                                                if (isGymInactive || isMemberPaused) return;
                                                                                e.stopPropagation();
                                                                                setSelectedPaymentMember({ ...ptPayment, gym_members: member } as any);
                                                                                setRecordPaymentOpen(true);
                                                                            }}
                                                                            disabled={isGymInactive || isMemberPaused}
                                                                        >
                                                                            Pay PT
                                                                        </Button>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>

                                                {/* Payment Status Badges */}
                                                {paymentBadges.length > 0 && (
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        {paymentBadges}
                                                    </div>
                                                )}

                                                {/* Action Bar */}
                                                <div className="flex items-center justify-between pt-1 border-t border-border/50" onClick={(e) => e.stopPropagation()}>
                                                    {/* Other Buttons on Left */}
                                                    <div className="flex items-center gap-1.5">
                                                        {hasPermission('renew_membership') && (
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                className="h-8 text-xs gap-1"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    handleOpenRenewDialog(member);
                                                                }}
                                                                disabled={isGymInactive || isMemberPaused}
                                                            >
                                                                <RefreshCw className="h-3 w-3 mr-1" />
                                                                Renew
                                                            </Button>
                                                        )}
                                                    </div>

                                                    {/* Edit, Delete, View and 3 Dots Menu on Right */}
                                                    <div className="flex items-center gap-1">
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-8 w-8 text-primary hover:text-primary hover:bg-primary/10"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                navigate(`/members/${member.id}`);
                                                            }}
                                                            title="View Member Profile"
                                                        >
                                                            <Eye className="h-4 w-4" />
                                                        </Button>

                                                        {hasPermission('edit_members') && (
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    handleOpenDialog(member);
                                                                }}
                                                                disabled={isGymInactive || isMemberPaused}
                                                                title="Edit Member"
                                                            >
                                                                <Edit className="h-4 w-4" />
                                                            </Button>
                                                        )}
                                                        {hasPermission('delete_members') && (
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                className="h-8 w-8 text-destructive hover:bg-destructive/10"
                                                                onClick={(e) => {
                                                                    if (isGymInactive || isMemberPaused) return;
                                                                    e.stopPropagation();
                                                                    handleDelete(member.id);
                                                                }}
                                                                disabled={isGymInactive || isMemberPaused}
                                                                title="Delete Member"
                                                            >
                                                                <Trash2 className="h-4 w-4" />
                                                            </Button>
                                                        )}

                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger asChild>
                                                                <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground" onClick={(e) => e.stopPropagation()}>
                                                                    <MoreHorizontal className="h-4 w-4" />
                                                                </Button>
                                                            </DropdownMenuTrigger>
                                                            <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                                                                {hasPermission('view_membership_history') && (
                                                                    <DropdownMenuItem onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        handleViewHistory(member);
                                                                    }}>
                                                                        <Eye className="h-4 w-4 mr-2" />
                                                                        View History
                                                                    </DropdownMenuItem>
                                                                )}
                                                                {hasPermission('edit_members') && (
                                                                    <DropdownMenuItem
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            handleOpenAssignStaff(member);
                                                                        }}
                                                                        disabled={isGymInactive || isMemberPaused}
                                                                    >
                                                                        <User className="h-4 w-4 mr-2" />
                                                                        Assign Staff
                                                                    </DropdownMenuItem>
                                                                )}
                                                                {hasPermission('renew_membership') && (
                                                                    <DropdownMenuItem
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            handleOpenRenewDialog(member);
                                                                        }}
                                                                        disabled={isGymInactive || isMemberPaused}
                                                                    >
                                                                        <RefreshCw className="h-4 w-4 mr-2" />
                                                                        Renew
                                                                    </DropdownMenuItem>
                                                                )}
                                                                {(hasPermission('add_payments') || (member.assigned_staff_id && member.assigned_staff_id.toString() === role?.staff_id?.toString())) && (() => {
                                                                    const actions = [];
                                                                    const outstandingPayments = visibleAllPayments.filter(p => p.payment_status !== 'paid');
                                                                    outstandingPayments.sort((a, b) => new Date(b.created_at || '').getTime() - new Date(a.created_at || '').getTime());

                                                                    outstandingPayments.forEach(payment => {
                                                                        const isLatest = !!(latestHistory && payment.membership_history_id === latestHistory.id);
                                                                        const label = getPaymentActionLabel(payment.remarks, isLatest);

                                                                        actions.push(
                                                                            <DropdownMenuItem
                                                                                key={`m-pay-${payment.id}`}
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    const paymentWithMember = { ...payment, gym_members: member };
                                                                                    setSelectedPaymentMember(paymentWithMember as any);
                                                                                    setRecordPaymentOpen(true);
                                                                                }}
                                                                                disabled={isGymInactive || isMemberPaused}
                                                                            >
                                                                                <IndianRupee className="h-4 w-4 mr-2" />
                                                                                {label} (₹{payment.due_amount})
                                                                            </DropdownMenuItem>
                                                                        );
                                                                    });

                                                                    const paidHistoryIds = allPayments.map(p => p.membership_history_id);
                                                                    const orphanHistories = sortedHistory.filter(h =>
                                                                        (h.payment_status === 'unpaid' || h.payment_status === 'partial') &&
                                                                        !paidHistoryIds.includes(h.id)
                                                                    );

                                                                    orphanHistories.forEach(history => {
                                                                        const isLatest = history.id === latestHistory?.id;
                                                                        const label = isLatest ? "Regenerate Invoice" : "Regenerate Past Invoice";

                                                                        actions.push(
                                                                            <DropdownMenuItem
                                                                                key={`m-regen-${history.id}`}
                                                                                onClick={async (e) => {
                                                                                    e.stopPropagation();
                                                                                    try {
                                                                                        const plan = plans.find(p => p.id === history.plan_id);
                                                                                        if (!plan) {
                                                                                            toast.error("Plan details not found, cannot regenerate invoice.");
                                                                                            return;
                                                                                        }
                                                                                        const loadingToast = toast.loading("Regenerating invoice...");
                                                                                        const { data: newPayment, error } = await supabase
                                                                                            .from("gym_membership_payments")
                                                                                            .insert({
                                                                                                membership_history_id: history.id,
                                                                                                member_id: member.id,
                                                                                                gym_id: gymId,
                                                                                                total_amount: plan.price,
                                                                                                paid_amount: 0,
                                                                                                due_amount: plan.price,
                                                                                                payment_status: 'unpaid',
                                                                                                billing_date: new Date().toISOString()
                                                                                            })
                                                                                            .select()
                                                                                            .single();

                                                                                        if (error) throw error;
                                                                                        toast.dismiss(loadingToast);
                                                                                        toast.success("Invoice regenerated");
                                                                                        await fetchMembers();
                                                                                        const paymentWithMember = { ...newPayment, gym_members: member };
                                                                                        setSelectedPaymentMember(paymentWithMember as any);
                                                                                        setRecordPaymentOpen(true);
                                                                                    } catch (err: any) {
                                                                                        toast.error("Failed to regenerate invoice: " + err.message);
                                                                                    }
                                                                                }}
                                                                                disabled={isGymInactive || isMemberPaused}
                                                                            >
                                                                                <IndianRupee className="h-4 w-4 mr-2" />
                                                                                {label}
                                                                            </DropdownMenuItem>
                                                                        );
                                                                    });

                                                                    return actions;
                                                                })()}
                                                            </DropdownMenuContent>
                                                        </DropdownMenu>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </CardContent>
                    </Card>

                    {/* Pagination Controls */}
                    {filteredMembers.length > 0 && (
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-6 px-2">
                            <div className="text-sm text-muted-foreground order-2 sm:order-1">
                                Page <span className="font-semibold text-foreground">{validCurrentPage}</span> of{" "}
                                <span className="font-semibold text-foreground">{totalPages}</span>{" "}
                                ({filteredMembers.length} member{filteredMembers.length === 1 ? "" : "s"})
                            </div>
                            <div className="flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto order-1 sm:order-2 justify-end">
                                <div className="flex items-center gap-2">
                                    <span className="text-sm text-muted-foreground whitespace-nowrap">Rows per page</span>
                                    <Select
                                        value={itemsPerPage.toString()}
                                        onValueChange={(val) => {
                                            setItemsPerPage(Number(val));
                                            setCurrentPage(1);
                                        }}
                                    >
                                        <SelectTrigger className="w-[70px] h-9">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="10">10</SelectItem>
                                            <SelectItem value="25">25</SelectItem>
                                            <SelectItem value="50">50</SelectItem>
                                            <SelectItem value="100">100</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <Pagination className="w-auto mx-0">
                                    <PaginationContent>
                                        <PaginationItem>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                                disabled={validCurrentPage === 1}
                                                className="gap-1 pl-2.5"
                                            >
                                                <ChevronLeft className="h-4 w-4" />
                                                <span>Previous</span>
                                            </Button>
                                        </PaginationItem>
                                        {Array.from({ length: totalPages }).map((_, idx) => {
                                            const pageNum = idx + 1;
                                            if (
                                                pageNum === 1 ||
                                                pageNum === totalPages ||
                                                Math.abs(pageNum - validCurrentPage) <= 1
                                            ) {
                                                return (
                                                    <PaginationItem key={pageNum}>
                                                        <PaginationLink
                                                            isActive={validCurrentPage === pageNum}
                                                            onClick={() => setCurrentPage(pageNum)}
                                                            className="cursor-pointer"
                                                        >
                                                            {pageNum}
                                                        </PaginationLink>
                                                    </PaginationItem>
                                                );
                                            }
                                            if (
                                                (pageNum === 2 && validCurrentPage > 3) ||
                                                (pageNum === totalPages - 1 && validCurrentPage < totalPages - 2)
                                            ) {
                                                return (
                                                    <PaginationItem key={pageNum}>
                                                        <PaginationEllipsis />
                                                    </PaginationItem>
                                                );
                                            }
                                            return null;
                                        })}
                                        <PaginationItem>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                                disabled={validCurrentPage === totalPages}
                                                className="gap-1 pr-2.5"
                                            >
                                                <span>Next</span>
                                                <ChevronRight className="h-4 w-4" />
                                            </Button>
                                        </PaginationItem>
                                    </PaginationContent>
                                </Pagination>
                            </div>
                        </div>
                    )}

                    <Dialog open={assignStaffOpen} onOpenChange={setAssignStaffOpen}>
                        <DialogContent className="sm:max-w-[400px]">
                            <DialogHeader>
                                <DialogTitle>Assign Staff</DialogTitle>
                            </DialogHeader>
                            <div className="space-y-4 py-4">
                                <div className="space-y-2">
                                    <Label>Member</Label>
                                    <div className="font-medium">{assignStaffMember?.full_name}</div>
                                </div>
                                <div className="space-y-2">
                                    <Label>Select Staff</Label>
                                    {!isOwnerOrSuperAdmin && assignStaffMember && assignStaffMember.assigned_staff_id && assignStaffMember.assigned_staff_id.toString() !== role?.staff_id?.toString() ? (
                                        <div className="py-2 px-3 rounded-md bg-muted text-sm font-medium border border-input min-h-[40px] flex items-center">
                                            {getAssignedStaffDisplayText(assignStaffMember)}
                                        </div>
                                    ) : (
                                        <Select
                                            value={selectedStaffId}
                                            onValueChange={setSelectedStaffId}
                                        >
                                            <SelectTrigger>
                                                <SelectValue placeholder="Select Staff" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="none">No Assigned Staff</SelectItem>
                                                {getDropdownStaffOptions().map((staff) => {
                                                    const roleName = staff.gym_roles?.name?.replace(/_/g, ' ');
                                                    const formattedRoleName = roleName ? ` (${roleName.charAt(0).toUpperCase() + roleName.slice(1)})` : '';
                                                    return (
                                                        <SelectItem key={staff.id} value={staff.id.toString()}>
                                                            {staff.full_name}{formattedRoleName}
                                                        </SelectItem>
                                                    );
                                                })}
                                            </SelectContent>
                                        </Select>
                                    )}
                                </div>
                            </div>
                            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 sm:gap-3 mt-6">
                                <Button variant="outline" className="w-full sm:w-auto" onClick={() => setAssignStaffOpen(false)}>Cancel</Button>
                                <Button className="gradient-primary w-full sm:w-auto" onClick={handleAssignStaffSubmit}>
                                    Save Assignment
                                </Button>
                            </div>
                        </DialogContent>
                    </Dialog>

                    <RecordPaymentDialog
                        open={recordPaymentOpen}
                        onOpenChange={setRecordPaymentOpen}
                        payment={selectedPaymentMember}
                        onSuccess={() => {
                            fetchMembers();
                            if (historyDialogOpen && viewingMember) {
                                handleViewHistory(viewingMember);
                            }
                        }}
                    />

                    <ImportMembersDialog
                        open={importDialogOpen}
                        onOpenChange={setImportDialogOpen}
                        gymId={gymId}
                        plans={plans}
                        staffList={staffList}
                        onSuccess={fetchMembers}
                        subscription={subscription}
                        currentMembersCount={members.length}
                        gyms={gyms}
                    />

                    {/* Mobile Floating Action Button for Add Member */}
                    {hasPermission('add_members') && !isGymInactive && (
                        <Button
                            type="button"
                            size="icon"
                            aria-label="Add Member"
                            onClick={() => {
                                handleOpenDialog();
                                setDialogOpen(true);
                            }}
                            className="lg:hidden fixed bottom-20 right-4 z-30 h-14 w-14 rounded-full gradient-primary shadow-glow app-press safe-bottom"
                        >
                            <Plus className="h-6 w-6 text-primary-foreground" />
                        </Button>
                    )}
                </>
            )}
        </>
    );
}
