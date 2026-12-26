import { useMemo, useState } from "react";
import { Dumbbell, Clock, Calendar } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useMemberPortal } from "./MemberLayout";

const DAY_NAMES: Record<number, string> = {
  1: "Monday",
  2: "Tuesday",
  3: "Wednesday",
  4: "Thursday",
  5: "Friday",
  6: "Saturday",
  7: "Sunday",
};

const SHORT_DAY_NAMES: Record<number, string> = {
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
  6: "Sat",
  7: "Sun",
};

export default function MemberWorkouts() {
  const { dashboardData } = useMemberPortal();
  const workoutPlan = dashboardData?.workoutPlan;
  const [selectedDay, setSelectedDay] = useState<number | "all">("all");

  const dayGroups = useMemo(() => {
    const items: any[] = workoutPlan?.gym_workout_plan_items || [];
    const groups = new Map<number, any[]>();

    for (const item of items) {
      const day = Number(item.day_of_week) || 0;
      if (!groups.has(day)) groups.set(day, []);
      groups.get(day)!.push(item);
    }

    return Array.from(groups.entries())
      .sort(([a], [b]) => a - b)
      .map(([day, dayItems]) => ({
        day,
        label: DAY_NAMES[day] || "Daily",
        shortLabel: SHORT_DAY_NAMES[day] || "Daily",
        items: dayItems.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)),
      }));
  }, [workoutPlan]);

  const visibleGroups =
    selectedDay === "all"
      ? dayGroups
      : dayGroups.filter((g) => g.day === selectedDay);

  return (
    <div className="space-y-6 animate-in fade-in-50 duration-200">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Workout Routine</h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Your personalized fitness regimen designed and updated by your gym trainers
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base sm:text-lg">
                {workoutPlan ? (workoutPlan.title || workoutPlan.name) : "Assigned Routine"}
              </CardTitle>
              <CardDescription>
                {workoutPlan?.notes || workoutPlan?.description || "Personalized exercise schedule prescribed by your gym trainer"}
              </CardDescription>
              {workoutPlan?.start_date && workoutPlan?.end_date && (
                <p className="text-xs text-muted-foreground mt-1">
                  Active Period: {workoutPlan.start_date} → {workoutPlan.end_date}
                  {workoutPlan.gym_staff?.full_name && ` • Trainer: ${workoutPlan.gym_staff.full_name}`}
                </p>
              )}
            </div>
            {workoutPlan && <Badge className="gradient-primary text-white font-bold w-fit">Active Routine</Badge>}
          </div>
        </CardHeader>
        <CardContent>
          {!dayGroups.length ? (
            <div className="text-center py-12 space-y-2">
              <Dumbbell className="h-10 w-10 mx-auto text-muted-foreground/60" />
              <p className="text-sm font-semibold">No workout routine assigned yet</p>
              <p className="text-xs text-muted-foreground">
                Ask your gym trainer to assign your personal workout plan.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Daywise Filter Bar */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedDay("all")}
                  className={cn(
                    "px-3 py-1.5 rounded-full text-xs font-semibold border shrink-0 transition-colors",
                    selectedDay === "all"
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-secondary/50 text-muted-foreground border-border hover:text-foreground"
                  )}
                >
                  All Days ({dayGroups.length})
                </button>
                {dayGroups.map((group) => (
                  <button
                    key={group.day}
                    type="button"
                    onClick={() => setSelectedDay(group.day)}
                    className={cn(
                      "px-3 py-1.5 rounded-full text-xs font-semibold border shrink-0 transition-colors",
                      selectedDay === group.day
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-secondary/50 text-muted-foreground border-border hover:text-foreground"
                    )}
                  >
                    {group.shortLabel} ({group.items.length})
                  </button>
                ))}
              </div>

              {/* Daywise Sections */}
              <div className="space-y-6">
                {visibleGroups.map((group) => (
                  <div key={group.day} className="space-y-3">
                    <div className="flex items-center justify-between border-b border-border/60 pb-2">
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-primary" />
                        <h3 className="text-sm sm:text-base font-bold text-foreground">
                          {group.label}
                        </h3>
                      </div>
                      <Badge variant="secondary" className="text-xs">
                        {group.items.length} {group.items.length === 1 ? "exercise" : "exercises"}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {group.items.map((item: any) => {
                        const restVal = item.rest_period || item.rest_seconds || "60s";
                        const restDisplay = /s|sec|min|n\/a/i.test(String(restVal)) ? restVal : `${restVal}s`;
                        const weightDisplay = item.weight
                          ? /kg|lb/i.test(String(item.weight))
                            ? item.weight
                            : `${item.weight}kg`
                          : null;

                        return (
                          <div
                            key={item.id}
                            className="p-4 rounded-xl border border-border bg-card/60 space-y-2 hover:border-primary/40 transition-colors shadow-sm"
                          >
                            <div className="flex items-center justify-between">
                              {item.muscle_group ? (
                                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-primary/10 text-primary">
                                  {item.muscle_group}
                                </span>
                              ) : (
                                <span />
                              )}
                              <span className="text-xs text-muted-foreground flex items-center gap-1 font-mono">
                                <Clock className="h-3 w-3" /> {restDisplay}
                              </span>
                            </div>
                            <p className="font-bold text-sm sm:text-base text-foreground">
                              {item.exercise_name}
                            </p>
                            <div className="flex items-center flex-wrap gap-3 text-xs text-muted-foreground font-mono pt-1.5 border-t border-border/50">
                              <span>Sets: <strong className="text-foreground">{item.sets}</strong></span>
                              <span>Reps: <strong className="text-foreground">{item.reps}</strong></span>
                              {weightDisplay && (
                                <span>Wt: <strong className="text-foreground">{weightDisplay}</strong></span>
                              )}
                              {item.duration && (
                                <span>Dur: <strong className="text-foreground">{item.duration}</strong></span>
                              )}
                            </div>
                            {item.notes && (
                              <p className="text-[11px] text-muted-foreground italic pt-0.5">
                                Note: {item.notes}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
