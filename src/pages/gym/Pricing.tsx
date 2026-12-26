
import React, { useEffect, useMemo, useState } from "react";
import { parseISO } from "date-fns";
import { Check, Loader2, Building2, Users, Calendar, Banknote, Plus, Minus, CreditCard, CornerDownRight, Download, Eye, FileText, AlertTriangle, MessageSquare, Send, History } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { useSubscription } from "@/contexts/SubscriptionContext";
import { useGym } from "@/hooks/useGym";
import { Zap } from "lucide-react";
import { pdfExportService } from "@/services/pdfExportService";

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:5000";

interface PlanPrice {
    id: number;
    plan_id: number;
    price: number;
    duration_value: number;
    duration_unit: 'month' | 'year';
    is_active: boolean;
}

interface Feature {
    id: number;
    name: string;
    description: string | null;
    feature_type: 'MODULE' | 'LIMIT' | 'ACTION';
}

interface PlanFeature {
    id: number;
    plan_id: number;
    feature_id: number;
    value: string;
    features: Feature;
}

interface Plan {
    id: number;
    name: string;
    description: string | null;
    max_gyms: number;
    max_members: number;
    whatsapp_quota_monthly?: number;
    whatsapp_quota_yearly?: number;
    is_active: boolean;
    plan_prices: PlanPrice[];
    plan_features: PlanFeature[];
}

interface SubscriptionHistoryRecord {
    id: number | string;
    isAddon: boolean;
    name: string;
    amount: number;
    status: string;
    created_at: string;
    duration: string;
    tx_id?: number | null;
    invoice_number?: string;
    start_date?: string;
    end_date?: string;
    max_gyms?: number;
    max_members?: number;
    addons?: {
        id: string | number;
        name: string;
        amount: number;
        created_at: string;
        duration?: string;
        quantity?: number;
        type?: string;
        tx_id?: number | null;
        invoice_number?: string;
    }[];
}

const hslToHex = (h: number, s: number, l: number): string => {
    s /= 100;
    l /= 100;
    const a = s * Math.min(l, 1 - l);
    const f = (n: number) => {
        const k = (n + h / 30) % 12;
        const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
        return Math.round(255 * color).toString(16).padStart(2, '0');
    };
    return `#${f(0)}${f(8)}${f(4)}`;
};

const getThemeColorHex = (): string => {
    try {
        const primaryHsl = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim();
        if (primaryHsl) {
            const parts = primaryHsl.split(/[\s,]+/);
            if (parts.length >= 3) {
                const h = parseFloat(parts[0]);
                const s = parseFloat(parts[1].replace('%', ''));
                const l = parseFloat(parts[2].replace('%', ''));
                if (!isNaN(h) && !isNaN(s) && !isNaN(l)) {
                    return hslToHex(h, s, l);
                }
            }
        }
    } catch (e) {
        console.error("Error getting theme color:", e);
    }
    return "#2563eb"; // default Gymatrix brand blue color
};

export default function Pricing() {
    const [plans, setPlans] = useState<Plan[]>([]);
    const [loading, setLoading] = useState(true);
    const [billingInterval, setBillingInterval] = useState<'month' | 'year'>('month');
    const [isExpired, setIsExpired] = useState(false);
    const [history, setHistory] = useState<SubscriptionHistoryRecord[]>([]);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [activeTab, setActiveTab] = useState<'plans' | 'extensions' | 'whatsapp' | 'history'>('plans');
    const [historyTab, setHistoryTab] = useState<'all' | 'plans' | 'extensions' | 'whatsapp'>('all');
    const [waHistory, setWaHistory] = useState<any[]>([]);
    const [waHistoryLoading, setWaHistoryLoading] = useState(false);
    const { subscription, refreshSubscription } = useSubscription();
    const { gymId } = useGym();
    const [carryOverCredit, setCarryOverCredit] = useState<number>(0);
    const [extensionCarryOverCredit, setExtensionCarryOverCredit] = useState<number>(0);
    const [activeGymCount, setActiveGymCount] = useState<number>(0);
    const [activeMemberCount, setActiveMemberCount] = useState<number>(0);
    const [confirmConflict, setConfirmConflict] = useState(false);

    // WhatsApp Wallet & Packs State
    const [waWallet, setWaWallet] = useState<any>(null);
    const [waPacks, setWaPacks] = useState<any[]>([]);
    const [loadingWaWallet, setLoadingWaWallet] = useState(false);
    const [buyingWaPackId, setBuyingWaPackId] = useState<number | null>(null);

    // Purchase Dialog States
    const [selectedPlanForPurchase, setSelectedPlanForPurchase] = useState<{ plan: Plan, price: PlanPrice } | null>(null);
    const [purchaseExtraGyms, setPurchaseExtraGyms] = useState<number>(0);
    const [purchaseExtraMembers, setPurchaseExtraMembers] = useState<number>(0);
    const [isPurchaseDialogOpen, setIsPurchaseDialogOpen] = useState(false);

    // Coupon States
    const [couponInput, setCouponInput] = useState("");
    const [appliedCoupon, setAppliedCoupon] = useState<{ id: string, code: string, discount: number } | null>(null);
    const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);
    const [couponError, setCouponError] = useState<string | null>(null);

    // Extensions State
    const [extensionPricing, setExtensionPricing] = useState<any[]>([]);
    const [extensionQtys, setExtensionQtys] = useState<Record<number, number>>({});
    const [isExtending, setIsExtending] = useState(false);
    const [downloadingInvoice, setDownloadingInvoice] = useState<string | number | null>(null);

    // Memoized pricing lookups
    const gymExtensionPrice = useMemo(() => extensionPricing.find(p => (p.type || '').toLowerCase().startsWith('gym')), [extensionPricing]);
    const memberExtensionPrice = useMemo(() => extensionPricing.find(p => (p.type || '').toLowerCase().startsWith('member')), [extensionPricing]);
    const gymUnitPrice = gymExtensionPrice?.unit_price || 0;
    const gymUnitQty = gymExtensionPrice?.unit_quantity || 1;
    const memberUnitPrice = memberExtensionPrice?.unit_price || 0;
    const memberUnitQty = memberExtensionPrice?.unit_quantity || 100;

    const targetGymsLimit = selectedPlanForPurchase ? (selectedPlanForPurchase.plan.max_gyms + purchaseExtraGyms) : 0;
    const targetMembersLimit = selectedPlanForPurchase ? (selectedPlanForPurchase.plan.max_members + purchaseExtraMembers) : 0;

    const hasGymLimitConflict = selectedPlanForPurchase ? (activeGymCount > targetGymsLimit) : false;
    const hasMemberLimitConflict = selectedPlanForPurchase ? (activeMemberCount > targetMembersLimit) : false;
    const hasLimitConflict = hasGymLimitConflict || hasMemberLimitConflict;

    const setQty = (id: number, val: number) => {
        setExtensionQtys(prev => ({ ...prev, [id]: val }));
    };

    // Helper to load Razorpay script dynamically
    const loadRazorpayScript = () => {
        return new Promise((resolve) => {
            const script = document.createElement("script");
            script.src = "https://checkout.razorpay.com/v1/checkout.js";
            script.onload = () => resolve(true);
            script.onerror = () => resolve(false);
            document.body.appendChild(script);
        });
    };

    const fetchWaWallet = async () => {
        if (!gymId) return;
        try {
            setLoadingWaWallet(true);
            const response = await fetch(`${BACKEND_URL}/api/whatsapp/wallet/${gymId}`);
            if (response.ok) {
                const data = await response.json();
                setWaWallet(data);
            }
        } catch (error) {
            console.error("Error fetching WhatsApp wallet:", error);
        } finally {
            setLoadingWaWallet(false);
        }
    };

    const fetchWaPacks = async () => {
        try {
            const response = await fetch(`${BACKEND_URL}/api/whatsapp/packs`);
            if (response.ok) {
                const data = await response.json();
                setWaPacks(data);
            }
        } catch (error) {
            console.error("Error fetching WhatsApp packs:", error);
        }
    };

    const handleBuyWaPack = async (pack: any) => {
        if (!gymId) {
            toast.error("No active gym selected");
            return;
        }

        const isLoaded = await loadRazorpayScript();
        if (!isLoaded) {
            toast.error("Razorpay SDK failed to load. Please check your internet connection.");
            return;
        }

        try {
            setBuyingWaPackId(pack.id);
            const { data: { user } } = await supabase.auth.getUser();

            const orderRes = await fetch(`${BACKEND_URL}/api/whatsapp/packs/create-order`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    gymId,
                    packId: pack.id,
                    userId: user?.id
                })
            });

            if (!orderRes.ok) {
                const err = await orderRes.json();
                throw new Error(err.error || "Failed to create order");
            }

            const orderData = await orderRes.json();

            const options = {
                key: orderData.keyId,
                amount: orderData.amount,
                currency: orderData.currency,
                name: "Gymatrix",
                description: `Purchase ${pack.name} (${pack.message_count.toLocaleString()} WhatsApp messages)`,
                order_id: orderData.orderId,
                handler: async (response: any) => {
                    const verifyToast = toast.loading("Verifying payment and crediting messages...");
                    try {
                        const verifyRes = await fetch(`${BACKEND_URL}/api/whatsapp/packs/verify-payment`, {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                razorpay_order_id: response.razorpay_order_id,
                                razorpay_payment_id: response.razorpay_payment_id,
                                razorpay_signature: response.razorpay_signature,
                                gymId,
                                packId: pack.id
                            })
                        });

                        toast.dismiss(verifyToast);
                        const verifyData = await verifyRes.json();

                        if (verifyRes.ok) {
                            toast.success(`Success! Added ${pack.message_count.toLocaleString()} extra WhatsApp messages to your shared subscription balance.`);
                            fetchWaWallet();
                            fetchWaHistory();
                            refreshSubscription();
                        } else {
                            toast.error(verifyData.error || "Payment verification failed");
                        }
                    } catch (e: any) {
                        toast.dismiss(verifyToast);
                        toast.error(e.message || "Payment verification failed");
                    } finally {
                        setBuyingWaPackId(null);
                    }
                },
                prefill: {
                    name: user?.user_metadata?.full_name || '',
                    email: user?.email || '',
                },
                theme: {
                    color: getThemeColorHex()
                },
                modal: {
                    ondismiss: () => {
                        setBuyingWaPackId(null);
                    }
                }
            };

            const rzp = new (window as any).Razorpay(options);
            rzp.open();
        } catch (err: any) {
            toast.error(err.message || "Error initiating pack purchase");
            setBuyingWaPackId(null);
        }
    };

    useEffect(() => {
        const init = async () => {
            await checkSubscription();
            fetchPlans();
            fetchHistory();
            fetchWaHistory();
            fetchActiveUsage();
        };
        init();
        fetchExtensionPricing();
        fetchWaPacks();
    }, []);

    useEffect(() => {
        if (gymId) {
            fetchWaWallet();
        }
    }, [gymId]);

    const fetchExtensionPricing = async () => {
        try {
            const response = await fetch(`${BACKEND_URL}/api/payments/extensions/prices`);
            if (response.ok) {
                const data = await response.json();
                setExtensionPricing(data);
            }
        } catch (error) {
            console.error("Error fetching extension prices:", error);
        }
    };

    const fetchHistory = async () => {
        try {
            setHistoryLoading(true);
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const response = await fetch(`${BACKEND_URL}/api/payments/history/${user.id}`);
            if (!response.ok) throw new Error("Failed to fetch history");

            const data = await response.json();
            setHistory(data);
        } catch (error) {
            console.error("Error fetching history:", error);
        } finally {
            setHistoryLoading(false);
        }
    };

    const fetchWaHistory = async () => {
        try {
            setWaHistoryLoading(true);
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const response = await fetch(`${BACKEND_URL}/api/whatsapp/packs/history/${user.id}`);
            if (!response.ok) throw new Error("Failed to fetch WhatsApp pack history");

            const data = await response.json();
            setWaHistory(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error("Error fetching WhatsApp pack history:", error);
        } finally {
            setWaHistoryLoading(false);
        }
    };

    const extensionHistory = useMemo(() => {
        const items: any[] = [];
        for (const sub of history) {
            if (Array.isArray(sub.addons)) {
                for (const addon of sub.addons) {
                    items.push({
                        ...addon,
                        parentPlanName: sub.name,
                        parentPeriod: sub.start_date && sub.end_date
                            ? `${new Date(sub.start_date).toLocaleDateString()} → ${new Date(sub.end_date).toLocaleDateString()}`
                            : 'N/A'
                    });
                }
            }
        }
        return items.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    }, [history]);

    const allHistory = useMemo(() => {
        const combined: any[] = [
            ...history.map((r) => ({
                uid: `plan-${r.id}`,
                id: r.id,
                category: 'Plan',
                title: r.name,
                details: `${r.max_gyms || 0} Gyms • ${r.max_members || 0} Members`,
                amount: r.amount,
                status: r.status,
                created_at: r.created_at,
                tx_id: r.tx_id
            })),
            ...extensionHistory.map((a) => ({
                uid: `ext-${a.id}`,
                id: a.id,
                category: 'Extension',
                title: a.name,
                details: `Added to ${a.parentPlanName}`,
                amount: a.amount,
                status: 'active',
                created_at: a.created_at,
                tx_id: a.tx_id
            })),
            ...waHistory.map((w) => ({
                uid: `wa-${w.id}`,
                id: w.id,
                category: 'WhatsApp',
                title: w.pack_name,
                details: `+${Number(w.messages_credited || 0).toLocaleString()} msgs (${w.gym_name || 'Account'})`,
                amount: w.amount_paid,
                status: w.status || 'active',
                created_at: w.created_at,
                tx_id: w.tx_id
            }))
        ];
        return combined.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    }, [history, extensionHistory, waHistory]);

    // Helper: Calculate credit from current active subscription
    const getCarryOverCredit = async () => {
        if (!subscription || subscription.status?.toLowerCase() === 'trial') return 0;
        if (!subscription.plan_price_id) return 0;

        const now = new Date();
        const start = new Date(subscription.start_date);
        const end = new Date(subscription.end_date);

        if (end <= now) return 0;

        try {
            // Fetch the PREVIOUS plan's base price (without extensions)
            const { data: previousPlanPrice, error } = await supabase
                .from('plan_prices')
                .select('price')
                .eq('id', subscription.plan_price_id)
                .maybeSingle();

            if (error || !previousPlanPrice || previousPlanPrice.price <= 0) return 0;

            const msInDay = 24 * 60 * 60 * 1000;
            const totalDays = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / msInDay));
            const remainingDays = Math.max(0, Math.ceil((end.getTime() - now.getTime()) / msInDay));

            // Calculate credit based on PREVIOUS PLAN'S base price and remaining days
            return Math.floor((previousPlanPrice.price / totalDays) * remainingDays);
        } catch (error) {
            console.error("Error calculating carry over credit:", error);
            return 0;
        }
    };

    // Helper: Calculate pro-rated extension carry-over credit
    const getExtensionCarryOverCredit = async () => {
        if (!subscription || subscription.status?.toLowerCase() !== 'active') return 0;

        const now = new Date();
        const end = new Date(subscription.end_date);
        if (end <= now) return 0;

        try {
            const msInDay = 24 * 60 * 60 * 1000;

            // Fetch extension addons for the current subscription
            const { data: addons, error } = await supabase
                .from('subscription_addons')
                .select('*')
                .eq('subscription_id', subscription.id);

            if (error || !addons || addons.length === 0) return 0;

            let totalCredit = 0;
            for (const addon of addons) {
                const addonPurchaseDate = new Date(addon.created_at);
                const addonTotalDays = Math.max(1, Math.ceil((end.getTime() - addonPurchaseDate.getTime()) / msInDay));
                const addonRemainingDays = Math.max(0, Math.ceil((end.getTime() - now.getTime()) / msInDay));

                if (addonRemainingDays > 0 && addonTotalDays > 0) {
                    const proRateRatio = addonRemainingDays / addonTotalDays;
                    totalCredit += Math.floor(addon.amount_paid * proRateRatio);
                }
            }

            return totalCredit;
        } catch (error) {
            console.error("Error calculating extension carry over credit:", error);
            return 0;
        }
    };

    // Update carry over credits when subscription changes
    useEffect(() => {
        getCarryOverCredit().then(credit => setCarryOverCredit(credit));
        getExtensionCarryOverCredit().then(credit => setExtensionCarryOverCredit(credit));
        fetchActiveUsage();
    }, [subscription]);

    const fetchActiveUsage = async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            // Fetch gyms owned by owner
            const { data: gymsData, error: gymsError } = await supabase
                .from("gyms")
                .select("id, is_active")
                .eq("owner_id", user.id);

            if (gymsError) throw gymsError;
            if (!gymsData) return;

            const activeGyms = gymsData.filter((g) => g.is_active !== false);
            setActiveGymCount(activeGyms.length);

            if (activeGyms.length > 0) {
                const gymIds = activeGyms.map((g) => g.id);
                const { count, error } = await supabase
                    .from("gym_members")
                    .select("id", { count: "exact", head: true })
                    .in("gym_id", gymIds)
                    .eq("is_deleted", false)
                    .eq("is_active", true);

                if (!error && count !== null) {
                    setActiveMemberCount(count);
                } else if (error) {
                    throw error;
                }
            } else {
                setActiveMemberCount(0);
            }
        } catch (error) {
            console.error("Error fetching active usage counts:", error);
        }
    };

    const checkSubscription = async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const { data } = await supabase
                .from('subscriptions')
                .select('status, end_date')
                .eq('user_id', user.id)
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle();

            if (!data) {
                setIsExpired(true);
                return;
            }

            const status = (data.status || '').toLowerCase();
            const isAllowedStatus = status === 'trial' || status === 'active';

            if (isAllowedStatus && data.end_date) {
                const endStr = String(data.end_date);
                const endDate = parseISO(endStr);
                if (!endStr.includes('T')) {
                    endDate.setHours(23, 59, 59, 999);
                }
                setIsExpired(endDate < new Date());
                return;
            }

            setIsExpired(!isAllowedStatus);
        } catch (error) {
            console.error("Error checking subscription:", error);
            setIsExpired(true);
        }
    };

    const fetchPlans = async () => {
        try {
            setLoading(true);
            const { data, error } = await supabase
                .from('plans')
                .select(`
                    *,
                    plan_prices (*),
                    plan_features (
                        *,
                        features (*)
                    )
                `)
                .eq('is_active', true)
                .eq('plan_prices.is_active', true)
                .order('id');

            if (error) throw error;
            setPlans(data || []);
        } catch (error: any) {
            console.error("Error fetching plans:", error);
            toast.error("Failed to load subscription plans");
        } finally {
            setLoading(false);
        }
    };

    const handleApplyCoupon = async () => {
        if (!couponInput || !selectedPlanForPurchase) return;

        try {
            setIsValidatingCoupon(true);
            setCouponError(null);

            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error("Please log in to apply coupon");

            const response = await fetch(`${BACKEND_URL}/api/coupons/validate`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    code: couponInput,
                    userId: user.id,
                    planId: selectedPlanForPurchase.plan.id,
                    duration: selectedPlanForPurchase.price.duration_unit,
                    amount: selectedPlanForPurchase.price.price +
                        (purchaseExtraGyms * gymUnitPrice / gymUnitQty) +
                        (purchaseExtraMembers * memberUnitPrice / memberUnitQty),
                    type: 'subscription'
                })
            });

            const data = await response.json();
            if (!response.ok) throw new Error(data.error || "Invalid coupon");

            setAppliedCoupon({
                id: data.couponId,
                code: couponInput.toUpperCase(),
                discount: data.discount
            });
            toast.success(`Coupon "${couponInput.toUpperCase()}" applied!`);
        } catch (error: any) {
            setCouponError(error.message);
            setAppliedCoupon(null);
        } finally {
            setIsValidatingCoupon(false);
        }
    };

    // Core Checkout Execution
    const performCheckout = async (plan: Plan, price: PlanPrice, extraGyms: number, extraMembers: number, couponCode?: string) => {
        if (!subscription) return;

        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
            toast.error("User not found.");
            return;
        }

        const res = await loadRazorpayScript();
        if (!res) {
            toast.error("Failed to load Razorpay SDK. Please check your connection.");
            return;
        }

        try {
            const loadingToast = toast.loading("Initiating purchase...");

            // 1. Create Order in Backend with bundled extensions
            const response = await fetch(`${BACKEND_URL}/api/payments/create-subscription-order`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    userId: user.id,
                    planPriceId: price.id,
                    subscriptionId: subscription.id,
                    extra_gyms: extraGyms,
                    extra_members: extraMembers,
                    couponCode: couponCode
                }),
            });

            if (!response.ok) {
                const err = await response.json();
                toast.dismiss(loadingToast);
                throw new Error(err.error || "Failed to create order");
            }

            const data = await response.json();
            toast.dismiss(loadingToast);

            // 2. Handle FREE Purchase (100% Discount)
            if (data.isFree) {
                toast.success(`Plan upgraded to ${plan.name} successfully! (100% Discount Applied)`);
                await refreshSubscription();
                await fetchHistory();
                return;
            }

            // 3. Open Razorpay Checkout for Paid Orders
            const options = {
                key: data.keyId,
                amount: data.amount,
                currency: data.currency,
                name: "Gymatrix",
                description: `Upgrade to ${plan.name} Plan`,
                order_id: data.orderId,
                handler: async function (paymentResponse: any) {
                    toast.loading("Verifying payment...", { id: "payment-verify" });
                    try {
                        const verifyRes = await fetch(`${BACKEND_URL}/api/payments/verify-subscription-payment`, {
                            method: "POST",
                            headers: {
                                "Content-Type": "application/json",
                            },
                            body: JSON.stringify({
                                razorpay_order_id: paymentResponse.razorpay_order_id,
                                razorpay_payment_id: paymentResponse.razorpay_payment_id,
                                razorpay_signature: paymentResponse.razorpay_signature,
                                transactionId: data.transactionId,
                                subscriptionId: subscription.id,
                                planPriceId: price.id,
                                userId: user.id
                            }),
                        });

                        if (!verifyRes.ok) throw new Error("Verification failed");

                        toast.success(`Plan upgraded to ${plan.name} successfully!`, { id: "payment-verify" });

                        await refreshSubscription();
                        await fetchHistory();
                    } catch (error: any) {
                        toast.error(error.message, { id: "payment-verify" });
                    }
                },
                prefill: { email: user.email },
                image: "https://cgmjxszkfdyzefxlwvjn.supabase.co/storage/v1/object/public/gymatrix-assets/logo.png?v=2",
                theme: { color: getThemeColorHex() },
            };

            const paymentObject = new (window as any).Razorpay(options);
            paymentObject.on('payment.failed', (resp: any) => toast.error(resp.error.description));
            paymentObject.open();

        } catch (error: any) {
            toast.error(error.message);
        }
    };

    // Helper: Check if a plan is a downgrade compared to current active subscription
    const isPlanDowngrade = (plan: Plan): boolean => {
        if (!subscription || subscription.status?.toLowerCase() !== 'active') return false;
        if (new Date(subscription.end_date) <= new Date()) return false;

        const currentPlan = plans.find(p => p.id === subscription.plan_id);
        if (!currentPlan) return false;

        // A plan is considered "lower" if it has fewer max_gyms OR fewer max_members
        return plan.max_gyms < currentPlan.max_gyms || plan.max_members < currentPlan.max_members;
    };

    // Trigger for plan purchase button
    const handleSubscribe = async (plan: Plan, price: PlanPrice) => {
        if (!subscription) {
            toast.error("Subscription details not found. Please log in again.");
            return;
        }

        const hasExtensions = (subscription.extra_gyms || 0) > 0 || (subscription.extra_members || 0) > 0;
        const hasCarryOver = carryOverCredit > 0;

        // Set state for dialog (incase it opens)
        // Reset coupon state and checkbox for new selection
        setCouponInput("");
        setAppliedCoupon(null);
        setCouponError(null);
        setConfirmConflict(false);

        setSelectedPlanForPurchase({ plan, price });
        setPurchaseExtraGyms(subscription.extra_gyms || 0);
        setPurchaseExtraMembers(subscription.extra_members || 0);

        // Always show the dialog so users can apply coupons or see the breakdown
        setIsPurchaseDialogOpen(true);
    };

    // Actual Checkout (called from Confirmation Dialog)
    const handleCheckout = async () => {
        if (!selectedPlanForPurchase) return;
        
        // Capture properties before closing dialog/resetting state
        const plan = selectedPlanForPurchase.plan;
        const price = selectedPlanForPurchase.price;
        const code = appliedCoupon?.code;

        setIsPurchaseDialogOpen(false);
        
        await performCheckout(
            plan,
            price,
            purchaseExtraGyms,
            purchaseExtraMembers,
            code
        );
    };

    const handleExtendLimit = async (type: 'gym' | 'member', quantity: number) => {
        if (!subscription) return;
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const res = await loadRazorpayScript();
        if (!res) {
            toast.error("Failed to load Razorpay SDK");
            return;
        }

        try {
            setIsExtending(true);
            const loadingToast = toast.loading("Creating extension order...");

            const response = await fetch(`${BACKEND_URL}/api/payments/extensions/create-order`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    userId: user.id,
                    subscriptionId: subscription.id,
                    type,
                    quantity
                }),
            });

            if (!response.ok) throw new Error("Order creation failed");
            const data = await response.json();
            toast.dismiss(loadingToast);

            const options = {
                key: data.keyId,
                amount: data.amount,
                currency: data.currency,
                name: "Gymatrix",
                description: `Extend ${type === 'gym' ? 'Gyms' : 'Members'} Limit`,
                order_id: data.orderId,
                handler: async function (paymentResponse: any) {
                    toast.loading("Activating extension...", { id: "ext-verify" });
                    try {
                        const verifyRes = await fetch(`${BACKEND_URL}/api/payments/extensions/verify-payment`, {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                razorpay_order_id: paymentResponse.razorpay_order_id,
                                razorpay_payment_id: paymentResponse.razorpay_payment_id,
                                razorpay_signature: paymentResponse.razorpay_signature,
                                transactionId: data.transactionId,
                                subscriptionId: subscription.id,
                                extensionType: type,
                                quantity
                            }),
                        });

                        if (!verifyRes.ok) throw new Error("Verification failed");
                        toast.success("Extension activated! Limits increased.", { id: "ext-verify" });
                        await refreshSubscription();
                        await fetchHistory();
                    } catch (error: any) {
                        toast.error(error.message, { id: "ext-verify" });
                    }
                },
                prefill: { email: user.email },
                image: "https://cgmjxszkfdyzefxlwvjn.supabase.co/storage/v1/object/public/gymatrix-assets/logo.png?v=2",
                theme: { color: getThemeColorHex() }
            };

            const rzp = new (window as any).Razorpay(options);
            rzp.open();

        } catch (error: any) {
            toast.error(error.message);
        } finally {
            setIsExtending(false);
        }
    };

    const handleDownloadInvoice = async (record: SubscriptionHistoryRecord | any) => {
        if (!record.tx_id) {
            toast.error("Invoice details not available.");
            return;
        }

        try {
            setDownloadingInvoice(record.id);
            const response = await fetch(`${BACKEND_URL}/api/payments/invoice/${record.tx_id}`);
            if (!response.ok) throw new Error("Failed to fetch invoice details");

            const data = await response.json();

            // Branding
            const gymBranding = "Gymatrix";

            await pdfExportService.exportInvoice(data, gymBranding, getThemeColorHex());
            toast.success("Invoice downloaded!");
        } catch (error: any) {
            console.error("Download invoice error:", error);
            toast.error(error.message || "Failed to download invoice");
        } finally {
            setDownloadingInvoice(null);
        }
    };

    // State for promo banner
    const [promoCoupon, setPromoCoupon] = useState<any>(null);

    useEffect(() => {
        const fetchPromo = async () => {
            const { data } = await supabase
                .from('coupons')
                .select('*, usage:coupon_usage(count)')
                .eq('is_active', true)
                .order('created_at', { ascending: false });
            
            const valid = data?.find((c: any) => c.show_in_banners && (c.usage?.[0]?.count || 0) < 20);
            if (valid) setPromoCoupon({ ...valid, count: valid.usage?.[0]?.count || 0 });
        };
        fetchPromo();
    }, []);

    return (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            {promoCoupon && (
                <div className="mb-10 relative overflow-hidden rounded-2xl p-1 gradient-primary shadow-lg shadow-primary/20 animate-in fade-in slide-in-from-top duration-700">
                    <div className="absolute inset-0 bg-white/5 backdrop-blur-3xl pointer-events-none"></div>
                    <div className="relative flex flex-col md:flex-row items-center justify-between gap-6 bg-card rounded-xl px-6 py-5">
                        <div className="flex flex-col md:flex-row items-center gap-5 text-center md:text-left w-full md:w-auto">
                            <div className="h-14 w-14 rounded-2xl gradient-primary flex items-center justify-center shadow-glow shrink-0">
                                <Zap className="h-7 w-7 text-white" />
                            </div>
                            <div className="space-y-1">
                                <h4 className="text-xl font-extrabold text-foreground flex flex-wrap items-center gap-2 justify-center md:justify-start">
                                    <span>Launch Celebration Offer!</span>
                                    <Badge variant="outline" className="bg-success/10 border-success/20 text-success text-[10px] h-5 px-2 font-bold tracking-normal shrink-0">
                                        {20 - promoCoupon.count} SPOTS LEFT
                                    </Badge>
                                </h4>
                                <p className="text-sm text-muted-foreground">
                                    Unlock <span className="font-bold text-primary">{promoCoupon.discount_type === 'PERCENTAGE' ? `${promoCoupon.discount_value}%` : `₹${promoCoupon.discount_value}`} OFF</span> your premium plan. Use code: 
                                    <code className="mt-2 md:mt-0 md:ml-2 inline-block px-3 py-0.5 bg-primary/5 text-primary font-black rounded-lg border border-primary/20 tracking-widest text-sm">
                                        {promoCoupon.code}
                                    </code>
                                </p>
                            </div>
                        </div>
                        <div className="flex flex-col items-center md:items-end gap-1 shrink-0 w-full md:w-auto">
                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Ending Soon</p>
                            <p className="text-xs font-medium text-foreground">First 20 Users Only</p>
                        </div>
                    </div>
                </div>
            )}

            <div className="flex flex-col items-center justify-center mb-8 text-center space-y-3">
                <h2 className="text-3xl font-bold tracking-tight">Simple, transparent pricing</h2>
                <p className="text-muted-foreground max-w-2xl">
                    Manage your subscription plan, extend gym & member limits, top up shared WhatsApp credits, and view billing history.
                </p>
            </div>

            <Tabs value={isExpired && (activeTab === 'extensions' || activeTab === 'whatsapp') ? 'plans' : activeTab} onValueChange={(v) => setActiveTab(v as any)} className="w-full">
                <div className="flex justify-center mb-10">
                    <TabsList className={`grid w-full ${isExpired ? 'max-w-md grid-cols-2' : 'max-w-2xl grid-cols-2 sm:grid-cols-4'} h-auto p-1.5 gap-1`}>
                        <TabsTrigger value="plans" className="py-2 text-xs sm:text-sm font-medium">
                            Plans
                        </TabsTrigger>
                        {!isExpired && (
                            <TabsTrigger value="extensions" className="py-2 text-xs sm:text-sm font-medium">
                                Plan Extensions
                            </TabsTrigger>
                        )}
                        {!isExpired && (
                            <TabsTrigger value="whatsapp" className="py-2 text-xs sm:text-sm font-medium">
                                WhatsApp Credits
                            </TabsTrigger>
                        )}
                        <TabsTrigger value="history" className="py-2 text-xs sm:text-sm font-medium">
                            Billing & History
                        </TabsTrigger>
                    </TabsList>
                </div>

                {!isExpired && activeTab === 'extensions' && (
                <div className="mt-0">
                    {subscription && subscription.status?.toLowerCase() !== 'trial' && extensionPricing.length > 0 ? (
                        <div className="max-w-7xl mx-auto mb-12">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <Plus className="h-6 w-6 text-primary" />
                                        <h3 className="text-2xl font-bold tracking-tight">Extend Your Limits</h3>
                                    </div>
                                    <p className="text-sm text-muted-foreground mt-1">
                                        Add extra gym branches or member slots pro-rated to your current subscription end date.
                                    </p>
                                </div>
                                <div className="flex items-center gap-3 text-xs bg-muted/50 px-4 py-2 rounded-xl border border-border">
                                    <span><strong>Current Max Gyms:</strong> {subscription.max_gyms}</span>
                                    <span className="text-border">|</span>
                                    <span><strong>Current Max Members:</strong> {subscription.max_members}</span>
                                </div>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        {extensionPricing.map((price) => {
                            const isGym = (price.type || '').toLowerCase().startsWith('gym');
                            const currentQty = extensionQtys[price.id] !== undefined ? extensionQtys[price.id] : price.unit_quantity;

                            // Human-friendly pro-rating based on days (100% on first day)
                            const now = new Date();
                            const startDate = subscription?.start_date ? new Date(subscription.start_date) : null;
                            const endDate = subscription?.end_date ? new Date(subscription.end_date) : null;

                            let durationRatio = 1;
                            let diffDays = 0;
                            if (startDate && endDate && endDate > now) {
                                // Calculate total days in the plan period
                                const totalDays = Math.max(1, Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)));
                                // Calculate how many full days have passed
                                const daysPassed = Math.floor((now.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));

                                // Ratio based on days (if 0 days passed, ratio is 1)
                                durationRatio = Math.max(0, Math.min(1, (totalDays - daysPassed) / totalDays));

                                // Actual remaining days for display
                                const remainMs = endDate.getTime() - now.getTime();
                                diffDays = Math.ceil(remainMs / (1000 * 60 * 60 * 24));
                            }

                            const baseAmount = (Number(currentQty || 0) / price.unit_quantity) * price.unit_price;
                            const totalPrice = Number(currentQty || 0) === 0 ? 0 : Math.max(1, Math.round(baseAmount * durationRatio));

                            return (
                                <Card key={price.id} className="border-primary/20 bg-background hover:border-primary/40 transition-colors">
                                    <CardHeader>
                                        <CardTitle className="flex items-center gap-2 text-xl capitalize">
                                            {isGym ? <Building2 className="h-5 w-5 text-primary" /> : <Users className="h-5 w-5 text-primary" />}
                                            {price.type}
                                        </CardTitle>
                                        <CardDescription className="flex flex-col gap-1">
                                            <span>₹{price.unit_price} / {price.unit_quantity} {isGym ? 'gym' : 'member'}{price.unit_quantity > 1 ? 's' : ''}</span>
                                            {subscription?.end_date && (
                                                <Badge variant="secondary" className="w-fit text-[10px] py-0 px-1 border-primary/20 bg-primary/10 text-primary">
                                                    Pro-rated for remaining plan duration
                                                </Badge>
                                            )}
                                        </CardDescription>
                                    </CardHeader>
                                    <CardContent className="space-y-6">
                                        <div className="flex items-center justify-between p-4 bg-muted/50 rounded-lg border border-border">
                                            <div className="space-y-1">
                                                <Label className="text-sm font-medium capitalize">Quantity ({price.type})</Label>
                                                <div className="flex items-center gap-3">
                                                    {isGym ? (
                                                        <div className="flex items-center border border-input rounded-md bg-background overflow-hidden">
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                className="h-9 w-9 rounded-none border-r"
                                                                onClick={() => setQty(price.id, Math.max(1, (currentQty as number) - 1))}
                                                            >
                                                                <Minus className="h-4 w-4" />
                                                            </Button>
                                                            <Input
                                                                type="number"
                                                                className="flex-1 w-12 border-none text-center focus-visible:ring-0 p-0 h-9"
                                                                value={currentQty}
                                                                onChange={(e) => setQty(price.id, e.target.value === '' ? '' as any : Math.max(0, parseInt(e.target.value) || 0))}
                                                            />
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                className="h-9 w-9 rounded-none border-l"
                                                                onClick={() => setQty(price.id, (Number(currentQty) || 0) + 1)}
                                                            >
                                                                <Plus className="h-4 w-4" />
                                                            </Button>
                                                        </div>
                                                    ) : (
                                                        <div className="flex items-center border border-input rounded-md bg-background overflow-hidden">
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                className="h-9 w-9 rounded-none border-r"
                                                                onClick={() => setQty(price.id, Math.max(1, (currentQty as number) - price.unit_quantity))}
                                                            >
                                                                <Minus className="h-4 w-4" />
                                                            </Button>
                                                            <Input
                                                                type="number"
                                                                className="flex-1 w-12 border-none text-center focus-visible:ring-0 p-0 h-9"
                                                                value={currentQty}
                                                                onChange={(e) => setQty(price.id, e.target.value === '' ? '' as any : Math.max(0, parseInt(e.target.value) || 0))}
                                                            />
                                                            <Button
                                                                variant="ghost"
                                                                size="icon"
                                                                className="h-9 w-9 rounded-none border-l"
                                                                onClick={() => setQty(price.id, (Number(currentQty) || 0) + price.unit_quantity)}
                                                            >
                                                                <Plus className="h-4 w-4" />
                                                            </Button>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-xs text-muted-foreground uppercase font-bold tracking-wider">Total for current plan</p>
                                                <p className="text-2xl font-bold text-foreground">₹{totalPrice.toLocaleString()}</p>
                                                <p className="text-[10px] text-muted-foreground">
                                                    {diffDays} days left ({(durationRatio * 100).toFixed(1)}% of plan)
                                                </p>
                                            </div>
                                        </div>
                                    </CardContent>
                                    <CardFooter>
                                        <Button
                                            className="w-full h-11 gradient-primary shadow-glow transition-transform hover:scale-[1.02] active:scale-95"
                                            disabled={isExtending || currentQty <= 0}
                                            onClick={() => handleExtendLimit(price.type, currentQty)}
                                        >
                                            {isExtending ? (
                                                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                                            ) : (
                                                <CreditCard className="h-4 w-4 mr-2" />
                                            )}
                                            Pay ₹{totalPrice.toLocaleString()} Now
                                        </Button>
                                    </CardFooter>
                                </Card>
                            );
                        })}
                    </div>
                </div>
            ) : activeTab === 'extensions' ? (
                <Card className="max-w-2xl mx-auto border-border/60 text-center py-10 px-6">
                    <CardHeader>
                        <CardTitle>Plan Extensions Unavailable</CardTitle>
                        <CardDescription>
                            Extra gyms and extra members can be added once you have an active paid subscription plan.
                        </CardDescription>
                    </CardHeader>
                    <CardFooter className="justify-center">
                        <Button onClick={() => setActiveTab('plans')} className="gradient-primary">
                            View Subscription Plans
                        </Button>
                    </CardFooter>
                </Card>
            ) : null}
                </div>
                )}

                {activeTab === 'plans' && (
                <div className="mt-0 mb-12">
                    {subscription && (
                        <div className="max-w-4xl mx-auto mb-8 w-full">
                    <Card className="border-primary/50 bg-primary/5">
                        <CardHeader className="pb-3 text-center sm:text-left">
                            <CardTitle className="flex flex-col sm:flex-row items-center gap-2">
                                Your Current Subscription
                                {(() => {
                                    const displayStatus = isExpired ? 'expired' : subscription.status.toLowerCase();
                                    return (
                                        <Badge
                                            variant={displayStatus === 'expired' ? "destructive" : "default"}
                                            className={displayStatus === 'active' ? 'bg-primary text-primary-foreground text-xs' :
                                                displayStatus === 'trial' ? 'bg-blue-500 text-white text-xs' : ''}
                                        >
                                            {displayStatus.charAt(0).toUpperCase() + displayStatus.slice(1)}
                                        </Badge>
                                    );
                                })()}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="flex flex-col sm:flex-row justify-between items-center text-sm">
                            <div className="space-y-1 text-center sm:text-left mb-4 sm:mb-0">
                                <div><span className="font-semibold text-muted-foreground">Current Plan:</span> {plans.find(p => p.id === subscription.plan_id)?.name || 'Free Tier'}</div>
                                <div><span className="font-semibold text-muted-foreground">Max Members:</span> {subscription.max_members}</div>
                                <div><span className="font-semibold text-muted-foreground">Max Gyms:</span> {subscription.max_gyms}</div>
                            </div>
                            <div className="text-center sm:text-right space-y-1">
                                <div><span className="font-semibold text-muted-foreground">Started:</span> {new Date(subscription.start_date).toLocaleDateString()}</div>
                                <div className={isExpired ? 'text-destructive font-bold' : ''}><span className="font-semibold text-muted-foreground">Ends:</span> {new Date(subscription.end_date).toLocaleDateString()}</div>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            )}

                    <div className="flex justify-center mb-10">
                        <div className="flex items-center space-x-4 bg-secondary/50 p-1 rounded-full border border-border">
                            <button
                                onClick={() => setBillingInterval('month')}
                                className={`px-6 py-2 rounded-full text-sm font-medium transition-all ${billingInterval === 'month'
                                    ? 'bg-background shadow-sm text-foreground'
                                    : 'text-muted-foreground hover:text-foreground'
                                    }`}
                            >
                                Monthly
                            </button>
                            <button
                                onClick={() => setBillingInterval('year')}
                                className={`px-6 py-2 rounded-full text-sm font-medium transition-all ${billingInterval === 'year'
                                    ? 'bg-background shadow-sm text-foreground'
                                    : 'text-muted-foreground hover:text-foreground'
                                    }`}
                            >
                                Yearly <span className="text-xs text-primary ml-1 font-normal">(Save ~20%)</span>
                            </button>
                        </div>
                    </div>

                    {loading ? (
                        <div className="flex justify-center items-center h-64">
                            <Loader2 className="h-8 w-8 animate-spin text-primary" />
                        </div>
                    ) : plans.length === 0 ? (
                        <div className="text-center py-12">
                            <p className="text-muted-foreground">No subscription plans available at the moment.</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-7xl mx-auto">
                            {plans.map((plan) => {
                                const price = plan.plan_prices.find(
                                    p => p.duration_unit === billingInterval
                                );

                                if (!price && plan.plan_prices.length === 0) return null;
                                if (!price) return null;

                                return (
                                    <Card
                                        key={plan.id}
                                        className={`relative flex flex-col hover:shadow-xl transition-all duration-300 border-border/50 ${plan.name.toLowerCase().includes('pro') ? 'border-primary/50 shadow-lg shadow-primary/5 ring-1 ring-primary/20' : ''
                                            } ${isPlanDowngrade(plan) ? 'border-destructive/40' : ''}`}
                                    >
                                        {plan.name.toLowerCase().includes('pro') && (
                                            <div className="absolute -top-4 left-1/2 -translate-x-1/2">
                                                <Badge className="gradient-primary text-primary-foreground px-4 py-1 text-xs">
                                                    Most Popular
                                                </Badge>
                                            </div>
                                        )}
                                        <CardHeader>
                                            <div className="flex justify-between items-start gap-2">
                                                <CardTitle className="text-2xl font-bold">{plan.name}</CardTitle>
                                                {!isExpired && subscription?.plan_id === plan.id && subscription?.status?.toLowerCase() === 'active' && (
                                                    <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">Current Plan</Badge>
                                                )}
                                            </div>
                                            <CardDescription>{plan.description}</CardDescription>
                                        </CardHeader>
                                        <CardContent className="flex-1 space-y-6">
                                            <div className="flex items-baseline gap-1">
                                                <span className="text-4xl font-extrabold">₹{price.price.toLocaleString()}</span>
                                                <span className="text-muted-foreground text-sm">/{price.duration_value} {price.duration_unit}</span>
                                            </div>

                                            <div className="space-y-3 text-sm">
                                                <div className="flex items-center gap-2 font-medium">
                                                    <Building2 className="h-4 w-4 text-primary" />
                                                    <span>Up to {plan.max_gyms} {plan.max_gyms === 1 ? 'Gym' : 'Gyms'}</span>
                                                </div>
                                                <div className="flex items-center gap-2 font-medium">
                                                    <Users className="h-4 w-4 text-primary" />
                                                    <span>Up to {plan.max_members.toLocaleString()} Members</span>
                                                </div>
                                                {(plan.whatsapp_quota_monthly || plan.whatsapp_quota_yearly) && (
                                                    <div className="flex items-center gap-2 font-medium text-emerald-600 dark:text-emerald-400">
                                                        <MessageSquare className="h-4 w-4" />
                                                        <span>
                                                            {billingInterval === 'year'
                                                                ? `${(plan.whatsapp_quota_yearly || (plan.whatsapp_quota_monthly || 0) * 12).toLocaleString()} WhatsApp msgs/yr`
                                                                : `${(plan.whatsapp_quota_monthly || 0).toLocaleString()} WhatsApp msgs/mo`}
                                                        </span>
                                                    </div>
                                                )}
                                                <Separator />
                                                <div className="space-y-2.5 pt-1">
                                                    {plan.plan_features
                                                        ?.filter(pf => pf.value !== 'false')
                                                        .map((pf) => (
                                                            <div key={pf.id} className="flex flex-col gap-1 text-sm pt-1">
                                                                <div className="flex items-center gap-3">
                                                                    <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                                                                        <Check className="h-4 w-4 text-primary" />
                                                                    </div>
                                                                    <div className="flex flex-col">
                                                                        <p className="font-medium text-foreground">
                                                                            {pf.features?.name}
                                                                            {pf.features?.feature_type === 'LIMIT' && pf.value !== 'true' && (
                                                                                <span className="text-primary font-bold ml-1">({pf.value})</span>
                                                                            )}
                                                                        </p>
                                                                        {pf.features?.description && (
                                                                            <p className="text-xs text-muted-foreground">{pf.features.description}</p>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        ))}
                                                </div>
                                            </div>
                                        </CardContent>
                                        <CardFooter className="pt-4">
                                            {(() => {
                                                const isDowngrade = isPlanDowngrade(plan);
                                                const isCurrentPlan = !isExpired && subscription?.plan_id === plan.id && subscription.status?.toLowerCase() === 'active';
                                                const isDisabled = isCurrentPlan || isDowngrade;

                                                return (
                                                    <div className="w-full relative group">
                                                        <Button
                                                            className={`w-full ${plan.name.toLowerCase().includes('pro') && !isDowngrade ? 'gradient-primary shadow-glow' : ''}`}
                                                            variant={plan.name.toLowerCase().includes('pro') && !isDowngrade ? 'default' : 'outline'}
                                                            onClick={() => handleSubscribe(plan, price)}
                                                            disabled={isDisabled}
                                                        >
                                                            {isCurrentPlan ? 'Current Plan' : isDowngrade ? 'Downgrade Plan' : 'Purchase Plan'}
                                                        </Button>
                                                        {isDowngrade && (
                                                            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block z-10">
                                                                <div className="bg-destructive text-white text-xs px-3 py-2 rounded shadow-lg whitespace-nowrap">
                                                                    Cannot downgrade while current plan is active
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })()}
                                        </CardFooter>
                                    </Card>
                                );
                            })}
                        </div>
                    )}
                </div>
                )}

                {activeTab === 'whatsapp' && (
                <div className="mt-0">
            {/* WhatsApp Messaging Quota & Add-on Packs Store (Monthly & Yearly) */}
            <div className="max-w-7xl mx-auto mb-12 w-full">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 mb-8">
                    <div>
                        <div className="flex items-center gap-2">
                            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500">
                                <MessageSquare className="h-5 w-5" />
                            </div>
                            <h3 className="text-2xl font-bold tracking-tight text-foreground">
                                WhatsApp Messaging & Top-Up Store
                            </h3>
                        </div>
                        <p className="text-sm text-muted-foreground mt-1">
                            Send automated welcome messages, membership expiry notices, and payment reminders via Meta WhatsApp Cloud API.
                        </p>
                    </div>

                    {/* Wallet Summary */}
                    {waWallet && (
                        <div className="space-y-3 shrink-0">
                            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-border/60 bg-card border border-border/70 rounded-2xl shadow-sm overflow-hidden">
                                <div className="px-5 py-3.5 flex flex-col justify-center">
                                    <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider whitespace-nowrap">
                                        {waWallet.credit_allocation_mode === 'per_gym' ? 'Plan Allowance (Per Gym)' : 'Shared Plan Allowance'}
                                    </span>
                                    <span className="text-base font-extrabold text-foreground mt-0.5 whitespace-nowrap">
                                        {waWallet.plan_quota_used} / {waWallet.plan_monthly_quota} <span className="text-xs font-medium text-muted-foreground">used</span>
                                    </span>
                                </div>
                                <div className="px-5 py-3.5 flex flex-col justify-center">
                                    <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider whitespace-nowrap">Shared Extra Credits</span>
                                    <span className="text-base font-extrabold text-amber-500 mt-0.5 whitespace-nowrap">
                                        +{Number(waWallet.addon_credits_balance || 0).toLocaleString()} <span className="text-xs font-medium text-amber-500/80">msgs</span>
                                    </span>
                                </div>
                                <div className="px-5 py-3.5 flex flex-col justify-center bg-emerald-500/5">
                                    <span className="text-[10px] uppercase font-bold text-emerald-700/80 dark:text-emerald-400/80 tracking-wider whitespace-nowrap">Total Available</span>
                                    <span className="text-lg font-black text-emerald-600 dark:text-emerald-400 mt-0.5 whitespace-nowrap">
                                        {(Math.max(0, (waWallet.plan_monthly_quota || 0) - (waWallet.plan_quota_used || 0)) + (waWallet.addon_credits_balance || 0)).toLocaleString()} msgs
                                    </span>
                                </div>
                            </div>

                            {Array.isArray(waWallet.branch_usage) && waWallet.branch_usage.length > 0 && (
                                <div className="bg-card border border-border/70 rounded-xl px-4 py-3">
                                    <div className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider mb-2">
                                        Credits Used by Gym
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {waWallet.branch_usage.map((b: any) => (
                                            <div
                                                key={b.gym_id}
                                                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs ${
                                                    b.is_current
                                                        ? "border-primary/40 bg-primary/5"
                                                        : "border-border/60 bg-muted/30"
                                                }`}
                                            >
                                                <span className="font-semibold text-foreground">{b.gym_name}</span>
                                                <span className="text-muted-foreground">
                                                    {waWallet.credit_allocation_mode === 'per_gym'
                                                        ? `${b.plan_quota_used}/${b.plan_monthly_quota} mo`
                                                        : `${b.plan_quota_used} used this mo`}{' '}
                                                    · {b.total_messages_sent} total sent
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* WhatsApp Top-Up Packs Grid */}
                {waPacks.length > 0 && (
                    <div className="space-y-4">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                                Available {billingInterval === 'year' ? 'Yearly (Annual Saver ~20% OFF)' : 'Monthly'} Top-Up Packs
                            </span>
                            <div className="flex gap-1 bg-muted/60 p-1 rounded-lg text-xs">
                                <button
                                    onClick={() => setBillingInterval('month')}
                                    className={`px-3 py-1 rounded-md transition-all font-medium ${billingInterval === 'month' ? 'bg-background shadow-xs text-foreground font-bold' : 'text-muted-foreground hover:text-foreground'}`}
                                >
                                    Monthly
                                </button>
                                <button
                                    onClick={() => setBillingInterval('year')}
                                    className={`px-3 py-1 rounded-md transition-all font-medium ${billingInterval === 'year' ? 'bg-background shadow-xs text-foreground font-bold' : 'text-muted-foreground hover:text-foreground'}`}
                                >
                                    Yearly (Annual Saver)
                                </button>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            {waPacks
                                .filter(p => p.duration_unit === billingInterval)
                                .map((pack) => (
                                    <Card key={pack.id} className="relative overflow-hidden border border-border/80 hover:border-emerald-500/60 hover:shadow-lg transition-all duration-300">
                                        <div className="absolute top-3 right-3">
                                            <Badge variant={pack.duration_unit === 'year' ? 'default' : 'secondary'} className="text-[10px] font-bold">
                                                {pack.duration_unit === 'year' ? '1 Year Validity' : '1 Month Validity'}
                                            </Badge>
                                        </div>
                                        <CardHeader className="pb-3">
                                            <CardTitle className="text-lg font-bold">{pack.name}</CardTitle>
                                            <CardDescription className="text-xs line-clamp-1">{pack.description}</CardDescription>
                                        </CardHeader>
                                        <CardContent className="space-y-3 pb-3">
                                            <div className="flex items-baseline justify-between">
                                                <div>
                                                    <span className="text-3xl font-black text-foreground">₹{pack.price}</span>
                                                    <span className="text-xs text-muted-foreground ml-1">/ {pack.duration_unit}</span>
                                                </div>
                                                <div className="text-right">
                                                    <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-lg block">
                                                        +{Number(pack.message_count).toLocaleString()} msgs
                                                    </span>
                                                    <span className="text-[10px] text-muted-foreground mt-0.5 block">
                                                        ₹{(pack.price / pack.message_count).toFixed(2)}/msg
                                                    </span>
                                                </div>
                                            </div>
                                        </CardContent>
                                        <CardFooter className="pt-2">
                                            <Button
                                                className="w-full gradient-primary shadow-glow h-10 text-xs font-bold"
                                                disabled={buyingWaPackId === pack.id}
                                                onClick={() => handleBuyWaPack(pack)}
                                            >
                                                {buyingWaPackId === pack.id ? (
                                                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                                                ) : (
                                                    <CreditCard className="h-4 w-4 mr-2" />
                                                )}
                                                Buy {Number(pack.message_count).toLocaleString()} Messages
                                            </Button>
                                        </CardFooter>
                                    </Card>
                                ))}
                        </div>
                    </div>
                )}
            </div>
                </div>
                )}

                {activeTab === 'history' && (
                <div className="mt-0">
                    <div className="max-w-7xl mx-auto mb-10">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                            <div className="flex items-center gap-2">
                                <History className="h-6 w-6 text-primary" />
                                <h3 className="text-2xl font-bold tracking-tight">Billing & History</h3>
                            </div>
                            <Tabs value={historyTab} onValueChange={(v) => setHistoryTab(v as any)}>
                                <TabsList className="grid grid-cols-4 h-auto p-1 gap-1">
                                    <TabsTrigger value="all" className="text-xs px-3 py-1.5">
                                        All ({allHistory.length})
                                    </TabsTrigger>
                                    <TabsTrigger value="plans" className="text-xs px-3 py-1.5">
                                        Plans ({history.length})
                                    </TabsTrigger>
                                    <TabsTrigger value="extensions" className="text-xs px-3 py-1.5">
                                        Plan Extensions ({extensionHistory.length})
                                    </TabsTrigger>
                                    <TabsTrigger value="whatsapp" className="text-xs px-3 py-1.5">
                                        WhatsApp Credits ({waHistory.length})
                                    </TabsTrigger>
                                </TabsList>
                            </Tabs>
                        </div>


                        {historyTab === 'all' && (
                            <Card className="border-border/50 overflow-hidden shadow-sm">
                                <CardContent className="p-0">
                                    <div className="hidden md:block overflow-x-auto">
                                        <table className="w-full text-sm text-left">
                                            <thead className="bg-muted/50 text-muted-foreground font-medium border-b border-border">
                                                <tr>
                                                    <th className="px-6 py-4">Item</th>
                                                    <th className="px-6 py-4">Type</th>
                                                    <th className="px-6 py-4">Details</th>
                                                    <th className="px-6 py-4">Amount</th>
                                                    <th className="px-6 py-4">Status</th>
                                                    <th className="px-6 py-4">Date</th>
                                                    <th className="px-6 py-4 text-right">Actions</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-border">
                                                {historyLoading && waHistoryLoading ? (
                                                    <tr>
                                                        <td colSpan={7} className="px-6 py-10 text-center text-muted-foreground">Loading billing history...</td>
                                                    </tr>
                                                ) : allHistory.length === 0 ? (
                                                    <tr>
                                                        <td colSpan={7} className="px-6 py-10 text-center text-muted-foreground">No billing history found.</td>
                                                    </tr>
                                                ) : (
                                                    allHistory.map((item) => (
                                                        <tr key={item.uid} className="hover:bg-muted/30 transition-colors">
                                                            <td className="px-6 py-4 font-semibold text-foreground">{item.title}</td>
                                                            <td className="px-6 py-4">
                                                                <Badge variant="outline" className="text-xs">
                                                                    {item.category}
                                                                </Badge>
                                                            </td>
                                                            <td className="px-6 py-4 text-muted-foreground">{item.details}</td>
                                                            <td className="px-6 py-4 font-medium">₹{Number(item.amount || 0).toLocaleString()}</td>
                                                            <td className="px-6 py-4">
                                                                <Badge
                                                                    variant={String(item.status).toLowerCase() === 'active' ? 'default' : String(item.status).toLowerCase() === 'expired' ? 'destructive' : 'secondary'}
                                                                    className={String(item.status).toLowerCase() === 'active' ? 'bg-emerald-100 text-emerald-800 border-none' : ''}
                                                                >
                                                                    {String(item.status).charAt(0).toUpperCase() + String(item.status).slice(1)}
                                                                </Badge>
                                                            </td>
                                                            <td className="px-6 py-4 text-muted-foreground">{new Date(item.created_at).toLocaleDateString()}</td>
                                                            <td className="px-6 py-4 text-right">
                                                                {item.tx_id ? (
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        className="h-8 gap-1.5 text-primary hover:text-primary hover:bg-primary/10"
                                                                        onClick={() => handleDownloadInvoice(item)}
                                                                        disabled={downloadingInvoice === item.id}
                                                                    >
                                                                        {downloadingInvoice === item.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                                                                        Invoice
                                                                    </Button>
                                                                ) : (
                                                                    <span className="text-xs text-muted-foreground italic">N/A</span>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    ))
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                    <div className="block md:hidden p-3 space-y-3 bg-muted/20">
                                        {allHistory.length === 0 ? (
                                            <div className="p-8 text-center text-muted-foreground">No billing history found.</div>
                                        ) : (
                                            allHistory.map((item) => (
                                                <div key={item.uid} className="bg-card p-4 rounded-xl border border-border/80 space-y-2">
                                                    <div className="flex justify-between items-center">
                                                        <span className="font-bold">{item.title}</span>
                                                        <Badge variant="outline" className="text-xs">{item.category}</Badge>
                                                    </div>
                                                    <div className="text-xs text-muted-foreground">
                                                        ₹{Number(item.amount || 0).toLocaleString()} • {item.details}
                                                    </div>
                                                    <div className="text-xs text-muted-foreground">
                                                        {new Date(item.created_at).toLocaleDateString()}
                                                    </div>
                                                    {item.tx_id && (
                                                        <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={() => handleDownloadInvoice(item)} disabled={downloadingInvoice === item.id}>
                                                            <Download className="h-3.5 w-3.5" />
                                                            Download Invoice
                                                        </Button>
                                                    )}
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        )}

                        {historyTab === 'plans' && (
                            <Card className="border-border/50 overflow-hidden shadow-sm">
                                <CardContent className="p-0">
                                    <div className="hidden md:block overflow-x-auto">
                                        <table className="w-full text-sm text-left">
                                            <thead className="bg-muted/50 text-muted-foreground font-medium border-b border-border">
                                                <tr>
                                                    <th className="px-6 py-4">Plan</th>
                                                    <th className="px-6 py-4 text-center">Limits</th>
                                                    <th className="px-6 py-4">Duration</th>
                                                    <th className="px-6 py-4">Amount</th>
                                                    <th className="px-6 py-4">Period</th>
                                                    <th className="px-6 py-4">Status</th>
                                                    <th className="px-6 py-4">Date</th>
                                                    <th className="px-6 py-4 text-right">Actions</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-border">
                                                {historyLoading ? (
                                                    <tr>
                                                        <td colSpan={8} className="px-6 py-10 text-center">
                                                            <div className="flex items-center justify-center gap-2 text-muted-foreground">
                                                                <Loader2 className="h-4 w-4 animate-spin" />
                                                                Loading plan history...
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ) : history.length === 0 ? (
                                                    <tr>
                                                        <td colSpan={8} className="px-6 py-10 text-center text-muted-foreground">
                                                            No subscription plan history found.
                                                        </td>
                                                    </tr>
                                                ) : (
                                                    history.map((record) => (
                                                        <tr key={record.id} className="hover:bg-muted/30 transition-colors">
                                                            <td className="px-6 py-4 font-semibold text-foreground">{record.name}</td>
                                                            <td className="px-6 py-4 text-center">
                                                                <div className="flex flex-col items-center gap-1">
                                                                    <span className="text-xs font-medium">{record.max_gyms || 0} Gyms</span>
                                                                    <span className="text-xs text-muted-foreground">{record.max_members || 0} Members</span>
                                                                </div>
                                                            </td>
                                                            <td className="px-6 py-4 capitalize">{record.duration}</td>
                                                            <td className="px-6 py-4 font-medium">₹{record.amount.toLocaleString()}</td>
                                                            <td className="px-6 py-4 text-muted-foreground whitespace-nowrap">
                                                                {record.start_date ? new Date(record.start_date).toLocaleDateString() : 'N/A'} → {record.end_date ? new Date(record.end_date).toLocaleDateString() : 'N/A'}
                                                            </td>
                                                            <td className="px-6 py-4">
                                                                <Badge
                                                                    variant={record.status.toLowerCase() === 'active' ? 'default' : record.status.toLowerCase() === 'expired' ? 'destructive' : 'secondary'}
                                                                    className={record.status.toLowerCase() === 'active' ? 'bg-emerald-100 text-emerald-800 border-none' : ''}
                                                                >
                                                                    {record.status.charAt(0).toUpperCase() + record.status.slice(1)}
                                                                </Badge>
                                                            </td>
                                                            <td className="px-6 py-4 text-muted-foreground">{new Date(record.created_at).toLocaleDateString()}</td>
                                                            <td className="px-6 py-4 text-right">
                                                                {record.tx_id ? (
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        className="h-8 gap-1.5 text-primary hover:text-primary hover:bg-primary/10"
                                                                        onClick={() => handleDownloadInvoice(record)}
                                                                        disabled={downloadingInvoice === record.id}
                                                                    >
                                                                        {downloadingInvoice === record.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                                                                        Invoice
                                                                    </Button>
                                                                ) : (
                                                                    <span className="text-xs text-muted-foreground italic">N/A</span>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    ))
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                    <div className="block md:hidden p-3 space-y-3 bg-muted/20">
                                        {historyLoading ? (
                                            <div className="p-8 text-center text-muted-foreground">Loading plan history...</div>
                                        ) : history.length === 0 ? (
                                            <div className="p-8 text-center text-muted-foreground">No subscription plan history found.</div>
                                        ) : (
                                            history.map((record) => (
                                                <div key={record.id} className="bg-card p-4 rounded-xl border border-border/80 space-y-2">
                                                    <div className="flex justify-between items-center">
                                                        <span className="font-bold">{record.name}</span>
                                                        <Badge variant={record.status.toLowerCase() === 'active' ? 'default' : record.status.toLowerCase() === 'expired' ? 'destructive' : 'secondary'}>
                                                            {record.status}
                                                        </Badge>
                                                    </div>
                                                    <div className="text-xs text-muted-foreground">
                                                        ₹{record.amount.toLocaleString()} • {record.max_gyms || 0} Gyms • {record.max_members || 0} Members
                                                    </div>
                                                    <div className="text-xs text-muted-foreground">
                                                        {record.start_date ? new Date(record.start_date).toLocaleDateString() : 'N/A'} → {record.end_date ? new Date(record.end_date).toLocaleDateString() : 'N/A'}
                                                    </div>
                                                    {record.tx_id && (
                                                        <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={() => handleDownloadInvoice(record)} disabled={downloadingInvoice === record.id}>
                                                            <Download className="h-3.5 w-3.5" />
                                                            Download Invoice
                                                        </Button>
                                                    )}
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        )}

                        {historyTab === 'extensions' && (
                            <Card className="border-border/50 overflow-hidden shadow-sm">
                                <CardContent className="p-0">
                                    <div className="hidden md:block overflow-x-auto">
                                        <table className="w-full text-sm text-left">
                                            <thead className="bg-muted/50 text-muted-foreground font-medium border-b border-border">
                                                <tr>
                                                    <th className="px-6 py-4">Extension</th>
                                                    <th className="px-6 py-4">Quantity</th>
                                                    <th className="px-6 py-4">Parent Plan</th>
                                                    <th className="px-6 py-4">Amount</th>
                                                    <th className="px-6 py-4">Date</th>
                                                    <th className="px-6 py-4 text-right">Actions</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-border">
                                                {historyLoading ? (
                                                    <tr>
                                                        <td colSpan={6} className="px-6 py-10 text-center text-muted-foreground">Loading extension history...</td>
                                                    </tr>
                                                ) : extensionHistory.length === 0 ? (
                                                    <tr>
                                                        <td colSpan={6} className="px-6 py-10 text-center text-muted-foreground">No plan extensions purchased yet.</td>
                                                    </tr>
                                                ) : (
                                                    extensionHistory.map((addon) => (
                                                        <tr key={addon.id} className="hover:bg-muted/30 transition-colors">
                                                            <td className="px-6 py-4 font-semibold text-foreground">{addon.name}</td>
                                                            <td className="px-6 py-4">+{addon.quantity} {addon.type}</td>
                                                            <td className="px-6 py-4 text-muted-foreground">{addon.parentPlanName}</td>
                                                            <td className="px-6 py-4 font-medium">₹{Number(addon.amount || 0).toLocaleString()}</td>
                                                            <td className="px-6 py-4 text-muted-foreground">{new Date(addon.created_at).toLocaleDateString()}</td>
                                                            <td className="px-6 py-4 text-right">
                                                                {addon.tx_id ? (
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        className="h-8 gap-1.5 text-primary hover:text-primary hover:bg-primary/10"
                                                                        onClick={() => handleDownloadInvoice(addon)}
                                                                        disabled={downloadingInvoice === addon.id}
                                                                    >
                                                                        {downloadingInvoice === addon.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                                                                        Invoice
                                                                    </Button>
                                                                ) : (
                                                                    <span className="text-xs text-muted-foreground italic">N/A</span>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    ))
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                    <div className="block md:hidden p-3 space-y-3 bg-muted/20">
                                        {extensionHistory.length === 0 ? (
                                            <div className="p-8 text-center text-muted-foreground">No plan extensions purchased yet.</div>
                                        ) : (
                                            extensionHistory.map((addon) => (
                                                <div key={addon.id} className="bg-card p-4 rounded-xl border border-border/80 space-y-2">
                                                    <div className="flex justify-between items-center">
                                                        <span className="font-bold">{addon.name}</span>
                                                        <span className="text-sm font-semibold">₹{Number(addon.amount || 0).toLocaleString()}</span>
                                                    </div>
                                                    <div className="text-xs text-muted-foreground">
                                                        {addon.parentPlanName} • {new Date(addon.created_at).toLocaleDateString()}
                                                    </div>
                                                    {addon.tx_id && (
                                                        <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={() => handleDownloadInvoice(addon)}>
                                                            <Download className="h-3.5 w-3.5" />
                                                            Download Invoice
                                                        </Button>
                                                    )}
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        )}

                        {historyTab === 'whatsapp' && (
                            <Card className="border-border/50 overflow-hidden shadow-sm">
                                <CardContent className="p-0">
                                    <div className="hidden md:block overflow-x-auto">
                                        <table className="w-full text-sm text-left">
                                            <thead className="bg-muted/50 text-muted-foreground font-medium border-b border-border">
                                                <tr>
                                                    <th className="px-6 py-4">Pack Name</th>
                                                    <th className="px-6 py-4">Messages Credited</th>
                                                    <th className="px-6 py-4">Purchased Via</th>
                                                    <th className="px-6 py-4">Amount</th>
                                                    <th className="px-6 py-4">Valid Until</th>
                                                    <th className="px-6 py-4">Status</th>
                                                    <th className="px-6 py-4">Date</th>
                                                    <th className="px-6 py-4 text-right">Actions</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-border">
                                                {waHistoryLoading ? (
                                                    <tr>
                                                        <td colSpan={8} className="px-6 py-10 text-center text-muted-foreground">Loading WhatsApp pack history...</td>
                                                    </tr>
                                                ) : waHistory.length === 0 ? (
                                                    <tr>
                                                        <td colSpan={8} className="px-6 py-10 text-center text-muted-foreground">No WhatsApp credit packs purchased yet.</td>
                                                    </tr>
                                                ) : (
                                                    waHistory.map((item) => (
                                                        <tr key={item.id} className="hover:bg-muted/30 transition-colors">
                                                            <td className="px-6 py-4 font-semibold text-foreground">{item.pack_name}</td>
                                                            <td className="px-6 py-4 font-medium text-emerald-600">+{Number(item.messages_credited || 0).toLocaleString()}</td>
                                                            <td className="px-6 py-4 text-muted-foreground">{item.gym_name || 'Account'}</td>
                                                            <td className="px-6 py-4 font-medium">₹{Number(item.amount_paid || 0).toLocaleString()}</td>
                                                            <td className="px-6 py-4 text-muted-foreground">{item.expires_at ? new Date(item.expires_at).toLocaleDateString() : 'N/A'}</td>
                                                            <td className="px-6 py-4">
                                                                <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 capitalize">
                                                                    {item.status || 'active'}
                                                                </Badge>
                                                            </td>
                                                            <td className="px-6 py-4 text-muted-foreground">{new Date(item.created_at).toLocaleDateString()}</td>
                                                            <td className="px-6 py-4 text-right">
                                                                {item.tx_id ? (
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        className="h-8 gap-1.5 text-primary hover:text-primary hover:bg-primary/10"
                                                                        onClick={() => handleDownloadInvoice(item)}
                                                                        disabled={downloadingInvoice === item.id}
                                                                    >
                                                                        {downloadingInvoice === item.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                                                                        Invoice
                                                                    </Button>
                                                                ) : (
                                                                    <span className="text-xs text-muted-foreground italic">N/A</span>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    ))
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                    <div className="block md:hidden p-3 space-y-3 bg-muted/20">
                                        {waHistory.length === 0 ? (
                                            <div className="p-8 text-center text-muted-foreground">No WhatsApp credit packs purchased yet.</div>
                                        ) : (
                                            waHistory.map((item) => (
                                                <div key={item.id} className="bg-card p-4 rounded-xl border border-border/80 space-y-2">
                                                    <div className="flex justify-between items-center">
                                                        <span className="font-bold">{item.pack_name}</span>
                                                        <span className="text-sm font-semibold text-emerald-600">+{Number(item.messages_credited || 0).toLocaleString()} msgs</span>
                                                    </div>
                                                    <div className="text-xs text-muted-foreground">
                                                        ₹{Number(item.amount_paid || 0).toLocaleString()} • {item.gym_name || 'Account'} • {new Date(item.created_at).toLocaleDateString()}
                                                    </div>
                                                    {item.tx_id && (
                                                        <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={() => handleDownloadInvoice(item)} disabled={downloadingInvoice === item.id}>
                                                            <Download className="h-3.5 w-3.5" />
                                                            Download Invoice
                                                        </Button>
                                                    )}
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        )}
                    </div>
                </div>
                )}
            </Tabs>

            {/* Purchase Confirmation & Extension Dialog */}
            <Dialog open={isPurchaseDialogOpen} onOpenChange={setIsPurchaseDialogOpen}>
                <DialogContent className="sm:max-w-[560px] max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Zap className="h-5 w-5 text-primary" />
                            Confirm Your Selection
                        </DialogTitle>
                        <DialogDescription>
                            Customize your limits and review the total before payment.
                        </DialogDescription>
                    </DialogHeader>

                    {/* Reset applied coupon when closed */}
                    {useEffect(() => {
                        if (!isPurchaseDialogOpen) {
                            setAppliedCoupon(null);
                            setCouponInput("");
                            setCouponError(null);
                        }
                    }, [isPurchaseDialogOpen]) as any}

                    <div className="space-y-5 py-4">
                        {/* Plan Summary */}
                        <div className="p-4 rounded-lg bg-primary/5 border border-primary/20 flex justify-between items-center">
                            <div className="space-y-1">
                                <p className="text-xs font-semibold uppercase tracking-wider text-primary">Target Plan</p>
                                <p className="font-bold text-lg">{selectedPlanForPurchase?.plan.name}</p>
                                <p className="text-xs text-muted-foreground">{selectedPlanForPurchase?.price.duration_value} {selectedPlanForPurchase?.price.duration_unit}(s)</p>
                            </div>
                            <div className="text-right">
                                <p className="text-xl font-bold">₹{selectedPlanForPurchase?.price.price.toLocaleString()}</p>
                            </div>
                        </div>

                        {/* Extensions Management */}
                        <div className="space-y-4">
                            {((subscription?.extra_gyms || 0) > 0 || (subscription?.extra_members || 0) > 0) && (
                                <div className="px-1">
                                    <h4 className="text-sm font-semibold mb-1">Carryover & Adjust Limits</h4>
                                    <p className="text-xs text-muted-foreground">Modify active extensions for your new plan period.</p>
                                </div>
                            )}

                            {/* Carry Over Credit Info */}
                            {(carryOverCredit > 0 || extensionCarryOverCredit > 0) && subscription && (
                                <div className="p-3 rounded-lg bg-orange-50 border border-orange-200 space-y-2">
                                    <div className="flex items-center gap-2">
                                        <CornerDownRight className="h-4 w-4 text-orange-600 flex-shrink-0" />
                                        <p className="text-sm font-semibold text-orange-800">Carry-Over Credit</p>
                                    </div>

                                    <div className="space-y-2 pl-6">
                                        {/* Plan Credit */}
                                        {carryOverCredit > 0 && (
                                            <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                                                <span className="text-muted-foreground col-span-1">Previous Plan:</span>
                                                <p className="font-medium text-foreground truncate">{subscription.plan_id ? plans.find(p => p.id === subscription.plan_id)?.name || 'Unknown' : 'N/A'}</p>
                                                <span className="text-muted-foreground">Remaining Days:</span>
                                                <p className="font-medium text-foreground">{Math.max(0, Math.ceil((new Date(subscription.end_date).getTime() - new Date().getTime()) / (24 * 60 * 60 * 1000)))} days</p>
                                                <span className="text-muted-foreground">Plan Credit:</span>
                                                <p className="font-bold text-orange-600">₹{carryOverCredit.toLocaleString()}</p>
                                            </div>
                                        )}

                                        {/* Extension Credit */}
                                        {extensionCarryOverCredit > 0 && (
                                            <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                                                {subscription && (subscription.extra_gyms || 0) > 0 && (
                                                    <>
                                                        <span className="text-muted-foreground">Extra Gyms:</span>
                                                        <p className="font-medium text-foreground">{subscription.extra_gyms}</p>
                                                    </>
                                                )}
                                                {subscription && (subscription.extra_members || 0) > 0 && (
                                                    <>
                                                        <span className="text-muted-foreground">Extra Members:</span>
                                                        <p className="font-medium text-foreground">{subscription.extra_members}</p>
                                                    </>
                                                )}
                                                <span className="text-muted-foreground">Extension Credit:</span>
                                                <p className="font-bold text-orange-600">₹{extensionCarryOverCredit.toLocaleString()}</p>
                                            </div>
                                        )}

                                        {/* Total Credit */}
                                        <div className="pt-2 border-t border-orange-200 flex justify-between items-center">
                                            <span className="text-xs font-semibold text-orange-800">Total Credit:</span>
                                            <span className="text-base font-bold text-orange-600">₹{(carryOverCredit + extensionCarryOverCredit).toLocaleString()}</span>
                                        </div>
                                    </div>
                                </div>
                            )}

                            <div className="grid grid-cols-1 gap-3">
                                {/* Extra Gyms */}
                                {subscription && (subscription.extra_gyms || 0) > 0 && (
                                    <div className="flex items-center justify-between p-3 rounded-md border border-border bg-muted/30">
                                        <div className="flex items-center gap-2">
                                            <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                                                <Building2 className="h-4 w-4 text-primary" />
                                            </div>
                                            <div>
                                                <p className="text-sm font-medium">Extra Gyms</p>
                                                <p className="text-[10px] text-muted-foreground">
                                                    ₹{gymUnitPrice} / {gymUnitQty} gym{gymUnitQty > 1 ? 's' : ''}
                                                    <span className="ml-1 text-primary font-semibold">(Current: {subscription.extra_gyms})</span>
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex items-center border border-input rounded-md bg-background h-9 overflow-hidden">
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-8 w-8 rounded-none border-r"
                                                disabled={purchaseExtraGyms <= (subscription?.extra_gyms || 0)}
                                                onClick={() => setPurchaseExtraGyms(Math.max(subscription?.extra_gyms || 0, purchaseExtraGyms - 1))}
                                            >
                                                <Minus className="h-3 w-3" />
                                            </Button>
                                            <Input
                                                type="number"
                                                className="w-12 h-8 border-none text-center focus-visible:ring-0 p-0"
                                                value={purchaseExtraGyms}
                                                onChange={(e) => setPurchaseExtraGyms(e.target.value === '' ? '' as any : Math.max(subscription?.extra_gyms || 0, parseInt(e.target.value) || 0))}
                                            />
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-8 w-8 rounded-none border-l"
                                                onClick={() => setPurchaseExtraGyms(purchaseExtraGyms + 1)}
                                            >
                                                <Plus className="h-3 w-3" />
                                            </Button>
                                        </div>
                                    </div>
                                )}

                                {/* Extra Members */}
                                {subscription && (subscription.extra_members || 0) > 0 && (
                                    <div className="flex items-center justify-between p-3 rounded-md border border-border bg-muted/30">
                                        <div className="flex items-center gap-2">
                                            <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                                                <Users className="h-4 w-4 text-primary" />
                                            </div>
                                            <div>
                                                <p className="text-sm font-medium">Extra Members</p>
                                                <p className="text-[10px] text-muted-foreground">
                                                    ₹{memberUnitPrice} / {memberUnitQty} member{memberUnitQty > 1 ? 's' : ''}
                                                    <span className="ml-1 text-primary font-semibold">(Current: {subscription.extra_members})</span>
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex items-center border border-input rounded-md bg-background h-9 overflow-hidden">
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-8 w-8 rounded-none border-r"
                                                disabled={purchaseExtraMembers <= (subscription?.extra_members || 0)}
                                                onClick={() => setPurchaseExtraMembers(Math.max(subscription?.extra_members || 0, purchaseExtraMembers - memberUnitQty))}
                                            >
                                                <Minus className="h-3 w-3" />
                                            </Button>
                                            <Input
                                                type="number"
                                                className="w-16 h-8 border-none text-center focus-visible:ring-0 p-0"
                                                value={purchaseExtraMembers}
                                                onChange={(e) => setPurchaseExtraMembers(e.target.value === '' ? '' as any : Math.max(subscription?.extra_members || 0, parseInt(e.target.value) || 0))}
                                            />
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-8 w-8 rounded-none border-l"
                                                onClick={() => setPurchaseExtraMembers(purchaseExtraMembers + memberUnitQty)}
                                            >
                                                <Plus className="h-3 w-3" />
                                            </Button>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Coupon Input Area */}
                            <div className="pt-2">
                                <Label className="text-xs mb-1.5 block">Discount Coupon</Label>
                                <div className="flex gap-2">
                                    <div className="relative flex-1">
                                        <Input
                                            placeholder="Enter coupon code"
                                            className={`uppercase font-bold tracking-wider h-9 ${appliedCoupon ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : ''}`}
                                            value={couponInput}
                                            onChange={(e) => {
                                                setCouponInput(e.target.value.toUpperCase());
                                                if (appliedCoupon) setAppliedCoupon(null);
                                            }}
                                            disabled={isValidatingCoupon}
                                        />
                                        {appliedCoupon && (
                                            <CheckCircle2 className="absolute right-2.5 top-2.5 h-4 w-4 text-emerald-600" />
                                        )}
                                    </div>
                                    <Button
                                        variant={appliedCoupon ? "ghost" : "outline"}
                                        size="sm"
                                        className={`h-9 px-4 ${appliedCoupon ? 'text-red-500 hover:text-red-600 hover:bg-red-50' : ''}`}
                                        onClick={appliedCoupon ? () => {
                                            setAppliedCoupon(null);
                                            setCouponInput("");
                                            setCouponError(null);
                                        } : handleApplyCoupon}
                                        disabled={(!couponInput && !appliedCoupon) || isValidatingCoupon}
                                    >
                                        {isValidatingCoupon ? <Loader2 className="h-4 w-4 animate-spin" /> : (appliedCoupon ? 'Remove' : 'Apply')}
                                    </Button>
                                </div>
                                {couponError && (
                                    <p className="text-[10px] text-red-500 mt-1 pl-1">{couponError}</p>
                                )}
                                {appliedCoupon && (
                                    <p className="text-[10px] text-emerald-600 mt-1 pl-1 font-medium italic">
                                        Coupon applied successfully!
                                    </p>
                                )}
                            </div>
                        </div>

                        {/* Plan Limit Warning */}
                        {hasLimitConflict && (
                            <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 space-y-3 animate-in fade-in slide-in-from-top-4 duration-300">
                                <div className="flex items-start gap-2.5">
                                    <AlertTriangle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
                                    <div className="space-y-1.5 flex-1">
                                        <h5 className="font-extrabold text-sm text-destructive">Plan Limit Conflict Warning</h5>
                                        <p className="text-xs text-muted-foreground leading-normal">
                                            Your current active resource usage exceeds the limits of the new plan:
                                        </p>
                                        <ul className="list-disc pl-4 text-xs text-muted-foreground space-y-1 mt-1">
                                            {hasGymLimitConflict && (
                                                <li>
                                                    Active Gyms: <span className="font-bold text-foreground">{activeGymCount}</span> (New Plan Limit: <span className="font-bold text-foreground">{targetGymsLimit}</span>)
                                                </li>
                                            )}
                                            {hasMemberLimitConflict && (
                                                <li>
                                                    Active Members: <span className="font-bold text-foreground">{activeMemberCount}</span> (New Plan Limit: <span className="font-bold text-foreground">{targetMembersLimit}</span>)
                                                </li>
                                            )}
                                        </ul>
                                        <p className="text-[11px] text-destructive/90 font-semibold leading-normal mt-2">
                                            If you proceed, excess gyms will be deactivated (locked) and excess members paused. No data will be deleted. You can select which ones to keep active upon return to the dashboard.
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center space-x-2 pt-1.5 border-t border-destructive/10">
                                    <Checkbox
                                        id="confirm-conflict"
                                        checked={confirmConflict}
                                        onCheckedChange={(checked) => setConfirmConflict(!!checked)}
                                    />
                                    <label
                                        htmlFor="confirm-conflict"
                                        className="text-xs font-semibold text-foreground cursor-pointer select-none leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                                    >
                                        I acknowledge and wish to proceed with the downgrade.
                                    </label>
                                </div>
                            </div>
                        )}

                        {/* Final Total */}
                        <div className="pt-4 border-t space-y-2">
                            <div className="flex justify-between text-sm">
                                <span className="text-muted-foreground">Plan Base Price ({selectedPlanForPurchase?.price.duration_unit})</span>
                                <span>₹{selectedPlanForPurchase?.price.price.toLocaleString()}</span>
                            </div>
                            {((purchaseExtraGyms * (gymUnitPrice || 0) / (gymUnitQty || 1)) + (purchaseExtraMembers * (memberUnitPrice || 0) / (memberUnitQty || 1))) > 0 && (
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted-foreground">Extensions Cost</span>
                                    <span className="text-emerald-600 font-medium">₹{(
                                        (purchaseExtraGyms * gymUnitPrice / gymUnitQty) +
                                        (purchaseExtraMembers * memberUnitPrice / memberUnitQty)
                                    ).toLocaleString()}</span>
                                </div>
                            )}

                            {appliedCoupon && (
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted-foreground flex items-center gap-1.5">
                                        Coupon Discount
                                        <Badge variant="secondary" className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 border-none text-[9px] h-4 py-0">
                                            {appliedCoupon.code}
                                        </Badge>
                                    </span>
                                    <span className="text-emerald-600 font-bold">-₹{appliedCoupon.discount.toLocaleString()}</span>
                                </div>
                            )}

                            {carryOverCredit > 0 && (
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted-foreground">Plan Carry-Over Credit</span>
                                    <span className="text-orange-600 font-medium">-₹{carryOverCredit.toLocaleString()}</span>
                                </div>
                            )}
                            {extensionCarryOverCredit > 0 && (
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted-foreground">Extension Carry-Over Credit</span>
                                    <span className="text-orange-600 font-medium">-₹{extensionCarryOverCredit.toLocaleString()}</span>
                                </div>
                            )}

                            <div className="flex justify-between items-center pt-2 border-t mt-2">
                                <span className="font-bold text-lg">Grand Total</span>
                                <span className="text-3xl font-black text-primary">
                                    ₹{Math.max(0, (
                                        (selectedPlanForPurchase?.price.price || 0) +
                                        (purchaseExtraGyms * gymUnitPrice / gymUnitQty) +
                                        (purchaseExtraMembers * memberUnitPrice / memberUnitQty) -
                                        (appliedCoupon?.discount || 0) -
                                        carryOverCredit -
                                        extensionCarryOverCredit
                                    )).toLocaleString()}
                                </span>
                            </div>
                        </div>
                    </div>

                    <DialogFooter className="flex flex-row items-center justify-between gap-3 w-full">
                        <Button variant="ghost" onClick={() => setIsPurchaseDialogOpen(false)} className="flex-1">
                            Cancel
                        </Button>
                        <Button
                            className="gradient-primary flex-[2]"
                            onClick={handleCheckout}
                            disabled={hasLimitConflict && !confirmConflict}
                        >
                            Purchase & Pay Now
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

        </div>
    );
}

function CheckCircle2(props: any) {
    return (
        <svg
            {...props}
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            <path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z" />
            <path d="m9 12 2 2 4-4" />
        </svg>
    )
}
