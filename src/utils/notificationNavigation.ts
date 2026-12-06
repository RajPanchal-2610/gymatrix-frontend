import { supabase } from "@/lib/supabase";

/**
 * Resolves the destination route when an owner/staff clicks a notification.
 * For UPI payment verification notifications, resolves the member ID from the
 * message (`#123`) or by looking up the UTR in `gym_payment_transactions`.
 */
export async function resolveNotificationRoute(notif: {
  type?: string;
  title?: string;
  message?: string;
}): Promise<string | null> {
  const type = notif.type || "";
  const message = notif.message || "";
  const title = notif.title || "";

  if (type === "payment" || title.includes("UPI Payment Verification")) {
    // 1. Fast path: extract (#123) from notification message
    const memberIdMatch = message.match(/\(#(\d+)\)/);
    if (memberIdMatch?.[1]) {
      return `/members/${memberIdMatch[1]}`;
    }

    // 2. Fallback for older notifications: look up member_id via UTR
    const utrMatch = message.match(/\(UTR:\s*([^)]+)\)/i);
    if (utrMatch?.[1]) {
      const utr = utrMatch[1].trim();
      const { data: txn } = await supabase
        .from("gym_payment_transactions")
        .select("gym_membership_payments(member_id)")
        .eq("transaction_reference", utr)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      const paymentRel = (txn as any)?.gym_membership_payments;
      const memberId = Array.isArray(paymentRel)
        ? paymentRel[0]?.member_id
        : paymentRel?.member_id;

      if (memberId) {
        return `/members/${memberId}`;
      }
    }

    return "/payments";
  }

  if (type === "new_member" || type === "membership_expiring") {
    return "/members";
  }
  if (type === "payment_received" || type === "overdue_payment") {
    return "/payments";
  }

  return null;
}
