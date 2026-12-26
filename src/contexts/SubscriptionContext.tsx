import { createContext, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import { supabase } from '@/lib/supabase';

export interface SubscriptionFeature {
    id: number;
    subscription_id: number;
    feature_id: number;
    value: string;
    features: {
        key: string;
        name: string;
        feature_type: string;
    }
}

export interface Subscription {
    id: number;
    user_id: string;
    plan_id: number;
    plan_price_id: number;
    status: 'active' | 'trial' | 'expired' | 'cancelled';
    start_date: string;
    end_date: string;
    max_gyms: number;
    max_members: number;
    extra_gyms?: number;
    extra_members?: number;
    extra_whatsapp_credits?: number;
    created_at?: string;
}

interface SubscriptionContextType {
    subscription: Subscription | null;
    features: SubscriptionFeature[];
    loading: boolean;
    isSubscriptionActive: boolean;
    hasFeature: (featureName: string) => boolean;
    refreshSubscription: () => Promise<void>;
}

const isSubscriptionEndDateExpired = (endDateValue?: string | null): boolean => {
    if (!endDateValue) return false;
    const endStr = String(endDateValue);
    const endDate = new Date(endStr);
    if (isNaN(endDate.getTime())) return false;
    if (!endStr.includes('T')) {
        endDate.setHours(23, 59, 59, 999);
    }
    return endDate.getTime() < Date.now();
};

const SubscriptionContext = createContext<SubscriptionContextType | undefined>(undefined);

export function SubscriptionProvider({ children }: { children: ReactNode }) {
    const [subscription, setSubscription] = useState<Subscription | null>(null);
    const [features, setFeatures] = useState<SubscriptionFeature[]>([]);
    const [loading, setLoading] = useState(true);
    const loadedUserIdRef = useRef<string | null>(null);

    const fetchSubscription = async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                loadedUserIdRef.current = null;
                setSubscription(null);
                setFeatures([]);
                setLoading(false);
                return;
            }

            // 1. Try fetching subscription belonging directly to the user (for owners)
            let { data: subData } = await supabase
                .from('subscriptions')
                .select('*')
                .eq('user_id', user.id)
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle();

            // 2. If no direct subscription, check if user is a staff member and fetch owner's subscription
            if (!subData) {
                const { data: staffRecord } = await supabase
                    .from('gym_staff')
                    .select('gym_id, gyms(owner_id)')
                    .eq('user_id', user.id)
                    .eq('is_deleted', false)
                    .eq('status', 'active')
                    .limit(1)
                    .maybeSingle();

                if (staffRecord?.gyms) {
                    const ownerId = (staffRecord.gyms as any).owner_id;
                    const { data: ownerSub } = await supabase
                        .from('subscriptions')
                        .select('*')
                        .eq('user_id', ownerId)
                        .order('created_at', { ascending: false })
                        .limit(1)
                        .maybeSingle();
                    
                    subData = ownerSub;
                }
            }

            if (subData) {
                setSubscription(subData as Subscription);

                const { data: subFeatures } = await supabase
                    .from('subscription_features')
                    .select(`
                        *,
                        features (
                            key,
                            name,
                            feature_type
                        )
                    `)
                    .eq('subscription_id', subData.id);

                if (subFeatures && subFeatures.length > 0) {
                    setFeatures(subFeatures as any);
                    loadedUserIdRef.current = user.id;
                } else {
                    setFeatures([]);
                    loadedUserIdRef.current = null;
                }
            } else {
                setSubscription(null);
                setFeatures([]);
                loadedUserIdRef.current = null;
            }
        } catch (error) {
            console.error("Error fetching subscription:", error);
            setSubscription(null);
            setFeatures([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchSubscription();

        // Listen for auth changes to re-fetch - skip redundant refetch on tab focus
        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
            if (event === 'SIGNED_IN') {
                if (session?.user?.id && loadedUserIdRef.current !== session.user.id) {
                    fetchSubscription();
                }
            } else if (event === 'SIGNED_OUT') {
                loadedUserIdRef.current = null;
                setSubscription(null);
                setFeatures([]);
                setLoading(false);
            }
        });

        return () => {
            subscription.unsubscribe();
        };
    }, []);

    const status = (subscription?.status || '').toLowerCase();
    const isSubscriptionActive =
        Boolean(subscription) &&
        (status === 'active' || status === 'trial') &&
        !isSubscriptionEndDateExpired(subscription?.end_date);

    const hasFeature = (featureName: string) => {
        // If still loading or subscription is inactive/expired, deny feature access
        if (loading || !isSubscriptionActive) return false;

        return features.some(f => {
            const nameMatch = f.features?.name?.toLowerCase().includes(featureName.toLowerCase());
            const keyMatch = f.features?.key?.toLowerCase().includes(featureName.toLowerCase());
            // Check strictly for truthy value string (assuming checkbox 'true'/'false' storage)
            const isEnabled = f.value === 'true';
            return (nameMatch || keyMatch) && isEnabled;
        });
    };

    return (
        <SubscriptionContext.Provider value={{ subscription, features, loading, isSubscriptionActive, hasFeature, refreshSubscription: fetchSubscription }}>
            {children}
        </SubscriptionContext.Provider>
    );
}

export function useSubscription() {
    const context = useContext(SubscriptionContext);
    if (context === undefined) {
        throw new Error('useSubscription must be used within a SubscriptionProvider');
    }
    return context;
}
