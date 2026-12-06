import { useState } from "react";
import { Lock, Loader2, ShieldCheck, Calendar, CreditCard, Building2, Phone, Mail, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { memberAuthService } from "@/services/memberAuthService";
import { useMemberPortal } from "./MemberLayout";
import { toast } from "sonner";

export default function MemberProfile() {
  const { member, dashboardData, daysLeft } = useMemberPortal();
  const memberInfo = dashboardData?.member;

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!currentPassword || !newPassword) {
      toast.error("Please fill in current and new password");
      return;
    }

    if (newPassword.length < 6) {
      toast.error("New password must be at least 6 characters");
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match");
      return;
    }

    setSavingPassword(true);
    try {
      await memberAuthService.changePassword(currentPassword, newPassword);
      toast.success("Password updated successfully!");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      toast.error(err.message || "Failed to change password");
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl animate-in fade-in-50 duration-200">
      <div>
        <h2 className="text-xl font-bold tracking-tight">My Profile</h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          View your membership details, gym info, and account security
        </p>
      </div>

      {/* Member Profile Summary */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base sm:text-lg">Personal & Membership Info</CardTitle>
              <CardDescription>Registered at {member?.gym_name}</CardDescription>
            </div>
            <Badge
              variant={memberInfo?.status === "active" ? "default" : "secondary"}
              className="uppercase text-[10px] font-bold tracking-wider"
            >
              {memberInfo?.status || "Active"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center gap-4">
            <Avatar className="h-16 w-16 border-2 border-primary/20 shrink-0">
              <AvatarImage src={memberInfo?.image_url} />
              <AvatarFallback className="bg-primary/10 text-primary text-xl font-bold uppercase">
                {memberInfo?.full_name ? memberInfo.full_name.substring(0, 2) : "M"}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-lg text-foreground truncate">
                  {memberInfo?.full_name || member?.full_name}
                </h3>
                {memberInfo?.id && (
                  <span className="text-xs font-mono text-muted-foreground bg-muted px-2 py-0.5 rounded-md">
                    #{String(memberInfo.id).padStart(6, "0")}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground font-mono flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-primary shrink-0" />
                {memberInfo?.phone || member?.phone}
              </p>
              {memberInfo?.email && (
                <p className="text-xs text-muted-foreground flex items-center gap-1.5 truncate">
                  <Mail className="h-3.5 w-3.5 text-primary shrink-0" />
                  {memberInfo.email}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-border">
            <div className="p-3 rounded-xl bg-muted/40 border border-border/50">
              <p className="text-[10px] uppercase font-semibold text-muted-foreground flex items-center gap-1">
                <CreditCard className="h-3 w-3 text-primary" /> Plan
              </p>
              <p className="text-xs sm:text-sm font-bold text-foreground mt-1 truncate">
                {memberInfo?.gym_membership_plans?.name || member?.plan_name || "Standard"}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-muted/40 border border-border/50">
              <p className="text-[10px] uppercase font-semibold text-muted-foreground flex items-center gap-1">
                <Calendar className="h-3 w-3 text-primary" /> Joined
              </p>
              <p className="text-xs sm:text-sm font-bold text-foreground mt-1">
                {memberInfo?.join_date || "—"}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-muted/40 border border-border/50">
              <p className="text-[10px] uppercase font-semibold text-muted-foreground flex items-center gap-1">
                <ShieldCheck className="h-3 w-3 text-primary" /> Expiry
              </p>
              <p className="text-xs sm:text-sm font-bold text-foreground mt-1">
                {memberInfo?.expiry_date || "Ongoing"}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-muted/40 border border-border/50">
              <p className="text-[10px] uppercase font-semibold text-muted-foreground">Days Left</p>
              <p className="text-xs sm:text-sm font-bold text-primary mt-1">
                {daysLeft > 0 ? `${daysLeft} Days` : "Expired"}
              </p>
            </div>
          </div>

          {(member?.gym_name || member?.gym_phone || member?.gym_address) && (
            <div className="p-3.5 rounded-xl bg-secondary/40 border border-border/60 space-y-1.5 text-xs">
              <p className="font-semibold text-foreground flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-primary shrink-0" />
                {member.gym_name}
              </p>
              {member.gym_address && (
                <p className="text-muted-foreground flex items-start gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-muted-foreground shrink-0 mt-0.5" />
                  <span>{member.gym_address}</span>
                </p>
              )}
              {member.gym_phone && (
                <p className="text-muted-foreground font-mono flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <a href={`tel:${member.gym_phone}`} className="hover:text-primary transition-colors">
                    {member.gym_phone}
                  </a>
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Change Password Form */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="text-base sm:text-lg">Change Portal Password</CardTitle>
              <CardDescription>Keep your account secure with a private password</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="currPass">Current Password</Label>
              <Input
                id="currPass"
                type="password"
                placeholder="Enter current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                disabled={savingPassword}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="newPass">New Password</Label>
                <Input
                  id="newPass"
                  type="password"
                  placeholder="Min. 6 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={savingPassword}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="confPass">Confirm New Password</Label>
                <Input
                  id="confPass"
                  type="password"
                  placeholder="Re-type new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={savingPassword}
                  required
                />
              </div>
            </div>

            <Button type="submit" disabled={savingPassword} className="w-full sm:w-auto text-xs">
              {savingPassword ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />
                  Updating Password...
                </>
              ) : (
                "Update Password"
              )}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
