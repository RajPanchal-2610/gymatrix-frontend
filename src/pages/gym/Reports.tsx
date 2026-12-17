import { Card, CardContent } from "@/components/ui/card";
import { ChevronRight, BarChart3, PieChart as PieChartIcon, Activity } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const GymReports = () => {
  const navigate = useNavigate();

  const reportCards = [
    {
      title: 'Revenue & Collection',
      description: 'Analyze your revenue trends over any time period.',
      icon: BarChart3,
      path: '/reports/collection',
      color: 'bg-blue-500/10 text-blue-500'
    },
    {
      title: 'Plan-wise Revenue',
      description: 'See which membership plans are driving your business.',
      icon: PieChartIcon,
      path: '/reports/plans',
      color: 'bg-purple-500/10 text-purple-500'
    },
    {
      title: 'Membership Lifecycle',
      description: 'Track admissions, renewals, and member churn.',
      icon: Activity,
      path: '/reports/lifecycle',
      color: 'bg-emerald-500/10 text-emerald-500'
    }
  ];

  return (
    <div className="space-y-8 animate-fade-in pb-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Gym Analytics & Reports</h1>
          <p className="text-muted-foreground mt-1">
            Comprehensive insights into your gym's financial and operational performance.
          </p>
        </div>
      </div>

      {/* Detailed Report Navigation */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {reportCards.map((card, idx) => (
          <Card 
            key={idx} 
            className="bg-sidebar/30 backdrop-blur-sm border-sidebar-border/50 hover:border-primary/50 transition-all cursor-pointer group"
            onClick={() => navigate(card.path)}
          >
            <CardContent className="p-6">
              <div className="flex flex-col h-full justify-between gap-6">
                <div className="space-y-4">
                  <div className={`h-12 w-12 rounded-xl flex items-center justify-center ${card.color}`}>
                    <card.icon className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold">{card.title}</h3>
                    <p className="text-sm text-muted-foreground mt-1">{card.description}</p>
                  </div>
                </div>
                <div className="flex items-center text-sm font-medium text-primary group-hover:gap-2 transition-all">
                  View Detailed Report
                  <ChevronRight className="h-4 w-4" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
};

export default GymReports;
