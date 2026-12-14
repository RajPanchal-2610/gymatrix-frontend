import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Download, ArrowLeft, Banknote, Smartphone, CreditCard } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { DateRangePicker } from '@/components/reports/DateRangePicker';
import { DateRange } from "react-day-picker";
import { subDays, startOfMonth, endOfMonth } from "date-fns";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useGym } from "@/hooks/useGym";
import { pdfExportService } from '@/services/pdfExportService';
import { toast } from 'sonner';

const PAYMENT_MODE_CARDS = [
  { mode: 'Cash', label: 'Cash', icon: Banknote, color: 'text-emerald-500 bg-emerald-500/10' },
  { mode: 'UPI', label: 'UPI', icon: Smartphone, color: 'text-sky-500 bg-sky-500/10' },
  { mode: 'Card', label: 'Card', icon: CreditCard, color: 'text-violet-500 bg-violet-500/10' },
] as const;

const formatPaymentMode = (mode?: string | null): string => {
  if (!mode) return 'Cash';
  return mode === 'Online' ? 'UPI' : mode;
};

const getTxMemberName = (tx: any): string => {
  const memberData = tx.gym_membership_payments?.gym_members;
  return (Array.isArray(memberData) ? memberData[0]?.full_name : memberData?.full_name) || 'Walking Member';
};

const getTxPlanName = (tx: any): string =>
  tx.gym_membership_payments?.gym_membership_history?.gym_membership_plans?.name || 'Manual Payment';

const RevenueCollectionReport = () => {
  const navigate = useNavigate();
  const { gymId, gyms } = useGym();
  const currentGym = gyms.find(g => g.id === gymId);
  const gymName = currentGym?.name || "Gymatrix Gym";

  const [date, setDate] = useState<DateRange | undefined>({
    from: startOfMonth(subDays(new Date(), 365)),
    to: endOfMonth(new Date()),
  });
  const [groupBy, setGroupBy] = useState<'month' | 'year'>('month');
  const [paymentMode, setPaymentMode] = useState<string>('all');

  const { data: reportData, isLoading } = useQuery({
    queryKey: ['collectionReport', date?.from, date?.to, groupBy, paymentMode],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const params = new URLSearchParams();
      if (date?.from) params.append('startDate', date.from.toISOString());
      if (date?.to) params.append('endDate', date.to.toISOString());
      params.append('groupBy', groupBy);
      if (paymentMode !== 'all') params.append('paymentMode', paymentMode);

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';
      const response = await fetch(`${backendUrl}/api/reports/collection?${params.toString()}`, {
        headers: {
          'Authorization': `Bearer ${session?.access_token}`
        }
      });
      if (!response.ok) throw new Error('Network response was not ok');
      return response.json();
    },
    enabled: !!date?.from
  });

  const handleExport = () => {
    if (!reportData?.details?.length) return;
    
    const headers = ["Date", "Member", "Plan", "Mode", "Amount", "Status"];
    const csvRows = reportData.details.map((tx: any) => {
      return [
        new Date(tx.paid_at).toLocaleDateString('en-IN'),
        `"${getTxMemberName(tx)}"`,
        `"${getTxPlanName(tx)}"`,
        `"${formatPaymentMode(tx.payment_mode)}"`,
        tx.amount,
        "Received"
      ].join(",");
    });

    const csvContent = [headers.join(","), ...csvRows].join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `revenue_report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportPDF = async () => {
    if (!reportData?.details?.length) return;

    try {
      toast.loading("Generating PDF...", { id: "export-pdf" });
      
      const summaryRows = (reportData.summary || []).map((d: any) => [
        d.label,
        `INR ${d.amount.toLocaleString()}`
      ]);

      const detailsRows = (reportData.details || []).map((tx: any) => {
        return [
          new Date(tx.paid_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
          getTxMemberName(tx),
          getTxPlanName(tx),
          formatPaymentMode(tx.payment_mode),
          `INR ${tx.amount.toLocaleString()}`,
          "Received"
        ];
      });

      await pdfExportService.exportReport({
        title: "Revenue & Collection Report",
        subtitle: `Period: ${date?.from ? new Date(date.from).toLocaleDateString('en-IN') : 'N/A'} - ${date?.to ? new Date(date.to).toLocaleDateString('en-IN') : 'N/A'}${paymentMode !== 'all' ? ` | Mode: ${paymentMode}` : ''}`,
        summary: {
          title: `Revenue Summary (${groupBy === 'month' ? 'Monthly' : 'Yearly'})`,
          headers: ["Period", "Total Collection"],
          rows: summaryRows
        },
        details: {
          title: "Detailed Transaction Records",
          headers: ["Date", "Member", "Plan", "Mode", "Amount", "Status"],
          rows: detailsRows
        }
      }, gymName);

      toast.success("PDF exported successfully", { id: "export-pdf" });
    } catch (error) {
      console.error("PDF Export Error:", error);
      toast.error("Failed to export PDF", { id: "export-pdf" });
    }
  };

  return (
    <div className="space-y-6 animate-fade-in pb-10">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate('/reports')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Revenue & Collection Report</h1>
            <p className="text-muted-foreground mt-1">Detailed breakdown of revenue trends for the selected period.</p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 w-full md:w-auto">
          <Select value={groupBy} onValueChange={(v: any) => setGroupBy(v)}>
            <SelectTrigger className="w-full sm:w-[130px] bg-white border border-primary/50 hover:border-primary transition-all shadow-sm text-slate-900 font-medium h-10 px-4 rounded-lg">
              <SelectValue placeholder="Group By" />
            </SelectTrigger>
            <SelectContent className="bg-white border-primary/20 text-slate-900">
              <SelectItem value="month">Monthly</SelectItem>
              <SelectItem value="year">Yearly</SelectItem>
            </SelectContent>
          </Select>
          <Select value={paymentMode} onValueChange={setPaymentMode}>
            <SelectTrigger className="w-full sm:w-[140px] bg-white border border-primary/50 hover:border-primary transition-all shadow-sm text-slate-900 font-medium h-10 px-4 rounded-lg">
              <SelectValue placeholder="All Modes" />
            </SelectTrigger>
            <SelectContent className="bg-white border-primary/20 text-slate-900">
              <SelectItem value="all">All Modes</SelectItem>
              <SelectItem value="Cash">Cash</SelectItem>
              <SelectItem value="UPI">UPI</SelectItem>
              <SelectItem value="Card">Card</SelectItem>
            </SelectContent>
          </Select>
          <div className="w-full sm:w-auto">
            <DateRangePicker date={date} setDate={setDate} />
          </div>
          <Button 
            className="gradient-primary shadow-glow h-10 w-full sm:w-auto"
            onClick={handleExportPDF}
            disabled={!reportData?.details?.length}
          >
            <Download className="h-4 w-4 mr-2" />
            PDF Report
          </Button>
          <Button 
            className="gradient-primary shadow-glow h-10 w-full sm:w-auto"
            onClick={handleExport}
            disabled={!reportData?.details?.length}
          >
            <Download className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Collection by Payment Mode */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {PAYMENT_MODE_CARDS.map(({ mode, label, icon: Icon, color }) => {
          const entry = (reportData?.byPaymentMode || []).find((m: any) => m.mode === mode);
          const amount = entry?.amount || 0;
          const count = entry?.count || 0;
          const isSelected = paymentMode === mode;

          return (
            <Card
              key={mode}
              onClick={() => setPaymentMode(isSelected ? 'all' : mode)}
              className={`cursor-pointer bg-sidebar/30 backdrop-blur-sm border-sidebar-border/50 transition-all hover:border-primary/50 ${
                isSelected ? 'ring-2 ring-primary border-primary' : ''
              }`}
              title={isSelected ? `Clear ${label} filter` : `Filter by ${label}`}
            >
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">{label}</p>
                  <p className="text-xl font-bold mt-1">₹{amount.toLocaleString()}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {count} {count === 1 ? 'payment' : 'payments'}
                  </p>
                </div>
                <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${color}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6">
        <Card className="bg-sidebar/30 backdrop-blur-sm border-sidebar-border/50 overflow-hidden">
          <CardHeader>
            <CardTitle>Revenue Trend</CardTitle>
            <CardDescription>
              Collection grouped by {groupBy === 'month' ? 'month' : 'year'}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-6">
            <div className="h-[220px] sm:h-[320px] md:h-[400px] w-full">
              {isLoading ? (
                <div className="h-full w-full flex items-center justify-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                </div>
              ) : reportData?.summary?.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={reportData?.summary || []} margin={{ top: 5, right: 5, left: -10, bottom: 5 }}>
                    <defs>
                      <linearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0ea5e9" stopOpacity={1} />
                        <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.8} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.1)" />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#888888', fontSize: 12 }}
                      dy={10}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      width={45}
                      tick={{ fill: '#888888', fontSize: 11 }}
                      tickFormatter={(value) => `₹${(value / 1000)}k`}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                      contentStyle={{
                        backgroundColor: 'rgba(17, 24, 39, 0.95)',
                        borderColor: 'rgba(255, 255, 255, 0.1)',
                        borderRadius: '12px',
                        backdropFilter: 'blur(8px)',
                        border: '1px solid rgba(255,255,255,0.1)'
                      }}
                      labelStyle={{ color: '#ffffff', fontWeight: 'bold', marginBottom: '4px' }}
                      itemStyle={{ color: '#0ea5e9' }}
                      formatter={(value) => [`₹${Number(value).toLocaleString()}`, 'Amount']}
                    />
                    <Bar
                      dataKey="amount"
                      radius={[6, 6, 0, 0]}
                      fill="url(#barGradient)"
                      barSize={80}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full w-full flex flex-col items-center justify-center text-muted-foreground bg-white/5 rounded-xl border border-dashed border-white/10">
                  <p className="text-lg font-medium">No collection data found</p>
                  <p className="text-sm">Try selecting a different date range or grouping.</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-sidebar/30 backdrop-blur-sm border-sidebar-border/50">
          <CardHeader>
            <CardTitle>Collection Summary</CardTitle>
            <CardDescription>Breakdown for the selected period</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="relative w-full overflow-auto scrollbar-none">
              <table className="w-full caption-bottom text-sm">
                <thead className="[&_tr]:border-b border-white/10">
                  <tr className="border-b transition-colors hover:bg-muted/50">
                    <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground whitespace-nowrap">Period</th>
                    <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground whitespace-nowrap">Total Collection</th>
                  </tr>
                </thead>
                <tbody className="[&_tr:last-child]:border-0">
                  {reportData?.summary?.length > 0 ? (
                    reportData.summary.map((row: any, idx: number) => (
                      <tr key={idx} className="border-b transition-colors hover:bg-white/5">
                        <td className="p-4 align-middle font-medium whitespace-nowrap">{row.label}</td>
                        <td className="p-4 align-middle text-right font-bold text-primary whitespace-nowrap">₹{row.amount.toLocaleString()}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={2} className="p-8 text-center text-muted-foreground whitespace-nowrap">
                        No transactions found for the selected period.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Detailed Records Section */}
        <Card className="bg-sidebar/30 backdrop-blur-sm border-sidebar-border/50">
          <CardHeader>
            <CardTitle>Detailed Transaction Records</CardTitle>
            <CardDescription>Individual collection entries for the selected period</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="relative w-full overflow-auto scrollbar-none">
              <table className="w-full caption-bottom text-sm">
                <thead className="[&_tr]:border-b border-white/10">
                  <tr className="border-b transition-colors hover:bg-muted/50">
                    <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground whitespace-nowrap">Date</th>
                    <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground whitespace-nowrap">Member</th>
                    <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground whitespace-nowrap">Plan</th>
                    <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground whitespace-nowrap">Mode</th>
                    <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground whitespace-nowrap">Amount</th>
                    <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground whitespace-nowrap">Status</th>
                  </tr>
                </thead>
                <tbody className="[&_tr:last-child]:border-0">
                  {reportData?.details?.length > 0 ? (
                    reportData.details.map((tx: any, idx: number) => {
                      return (
                        <tr key={idx} className="border-b transition-colors hover:bg-white/5">
                          <td className="p-4 align-middle text-xs text-muted-foreground whitespace-nowrap">
                            {new Date(tx.paid_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                          </td>
                          <td className="p-4 align-middle font-medium whitespace-nowrap">{getTxMemberName(tx)}</td>
                          <td className="p-4 align-middle text-xs text-muted-foreground whitespace-nowrap">{getTxPlanName(tx)}</td>
                          <td className="p-4 align-middle text-xs whitespace-nowrap">
                            <span className="bg-primary/10 text-primary px-2 py-0.5 rounded-md font-medium">
                              {formatPaymentMode(tx.payment_mode)}
                            </span>
                          </td>
                          <td className="p-4 align-middle font-bold text-primary whitespace-nowrap">₹{tx.amount.toLocaleString()}</td>
                          <td className="p-4 align-middle text-right whitespace-nowrap">
                            <span className="bg-emerald-500/10 text-emerald-500 px-2 py-1 rounded-full text-[10px] font-medium uppercase tracking-wider whitespace-nowrap">Received</span>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-muted-foreground whitespace-nowrap">
                        No individual records found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default RevenueCollectionReport;
