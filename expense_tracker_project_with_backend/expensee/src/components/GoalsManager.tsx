import { useState, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { getTransactions, formatCurrency } from '@/lib/storage';
import { apiClient } from '@/lib/api';
import { formatDateDhaka } from '@/lib/dhakaTime';
import { ControlPanel, PageBody, Scorecard, Sheet, Tag } from '@/components/erp';
import { confirmAction } from '@/components/ConfirmDialog';
import { Skeleton } from '@/components/ui/skeleton';
import DatePicker from '@/components/DatePicker';
import { toast } from 'sonner';
import { listJoin } from '@/lib/text';
import { Clock, Edit, PauseCircle, Plus, Star, Trash2 } from 'lucide-react';
import { Goal, Transaction } from '@/types';

interface GoalsManagerProps {
  onDataChange: () => void;
}

export default function GoalsManager({ onDataChange }: GoalsManagerProps) {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [addFundsGoalId, setAddFundsGoalId] = useState<string | null>(null);
  const [addFundsAmount, setAddFundsAmount] = useState('');

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    targetAmount: '',
    currentAmount: '',
    deadline: '',
    priority: 'medium' as 'low' | 'medium' | 'high',
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [rawGoals, txns] = await Promise.all([
        apiClient.getGoals(),
        getTransactions(),
      ]);
      const gls = (rawGoals as Record<string, unknown>[]).map(mapServerGoal);
      setGoals(gls as Goal[]);
      setTransactions(txns as Transaction[]);
    } catch (e) {
      console.error('GoalsManager loadData error', e);
    } finally {
      setLoaded(true);
    }
  };

  /** Map server snake_case goal to frontend camelCase Goal */
  const mapServerGoal = (g: Record<string, unknown>): Goal => ({
    id:            String(g.id ?? ''),
    title:         String(g.name ?? ''),
    description:   g.description ? String(g.description) : undefined,
    targetAmount:  Number(g.target_amount ?? 0),
    currentAmount: Number(g.current_amount ?? 0),
    deadline:      String(g.deadline ?? ''),
    priority:      (g.priority as Goal['priority']) || 'medium',
    status:        (g.status as Goal['status']) || 'active',
    createdAt:     String(g.created_at ?? ''),
    updatedAt:     String(g.updated_at ?? ''),
  });

  // Calculate financial insights from transactions
  const financialInsights = useMemo(() => {
    const now = new Date();
    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const recentTransactions = transactions.filter(t => new Date(t.date) >= thirtyDaysAgo);

    const monthlyIncome = recentTransactions
      .filter(t => t.type === 'income')
      .reduce((sum, t) => sum + t.amount, 0);

    const monthlyExpenses = recentTransactions
      .filter(t => t.type === 'expense')
      .reduce((sum, t) => sum + t.amount, 0);

    const dailyAvgExpense = monthlyExpenses / 30;
    const dailyAvgIncome = monthlyIncome / 30;
    const dailySavings = dailyAvgIncome - dailyAvgExpense;

    return {
      monthlyIncome,
      monthlyExpenses,
      monthlySavings: monthlyIncome - monthlyExpenses,
      dailyAvgExpense,
      dailyAvgIncome,
      dailySavings,
    };
  }, [transactions]);

  // Calculate goal insights
  const getGoalInsights = (goal: Goal) => {
    const remaining = goal.targetAmount - goal.currentAmount;
    const progress = goal.targetAmount > 0 ? (goal.currentAmount / goal.targetAmount) * 100 : 0;
    const deadlineDate = new Date(goal.deadline);
    const now = new Date();
    const daysRemaining = Math.max(0, Math.ceil((deadlineDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));

    const dailySavingsNeeded = daysRemaining > 0 ? remaining / daysRemaining : remaining;
    const monthlySavingsNeeded = dailySavingsNeeded * 30;

    // Auto-detect: how many days needed based on current savings rate
    const daysNeededAtCurrentRate = financialInsights.dailySavings > 0
      ? Math.ceil(remaining / financialInsights.dailySavings)
      : Infinity;

    // How much to cut daily spending
    const dailyCutNeeded = daysRemaining > 0
      ? Math.max(0, dailySavingsNeeded - financialInsights.dailySavings)
      : 0;

    const isOnTrack = financialInsights.dailySavings >= dailySavingsNeeded;
    const isOverdue = daysRemaining === 0 && remaining > 0;

    return {
      remaining,
      progress: Math.min(progress, 100),
      daysRemaining,
      dailySavingsNeeded,
      monthlySavingsNeeded,
      daysNeededAtCurrentRate,
      dailyCutNeeded,
      isOnTrack,
      isOverdue,
    };
  };

  const resetForm = () => {
    setFormData({
      title: '',
      description: '',
      targetAmount: '',
      currentAmount: '',
      deadline: '',
      priority: 'medium',
    });
    setEditingGoal(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const missing = [
      !formData.title.trim() && 'goal name',
      !formData.targetAmount && 'target',
      !formData.deadline && 'deadline',
    ].filter(Boolean);
    if (missing.length) {
      toast.error(`Add the ${listJoin(missing as string[])}.`);
      return;
    }

    try {
      const currentAmt = parseFloat(formData.currentAmount || '0');
      const targetAmt  = parseFloat(formData.targetAmount);
      const autoStatus = currentAmt >= targetAmt ? 'completed' : formData.priority === 'high' ? 'active' : 'active';

      const payload = {
        name:           formData.title,
        description:    formData.description || null,
        target_amount:  targetAmt,
        current_amount: currentAmt,
        deadline:       new Date(formData.deadline).toISOString(),
        priority:       formData.priority,
        status:         currentAmt >= targetAmt ? 'completed' as const : autoStatus as 'active',
      };

      if (editingGoal) {
        await apiClient.updateGoal(editingGoal.id, payload);
        toast.success(`${formData.title.trim()} saved`);
      } else {
        await apiClient.createGoal(payload);
        toast.success(`${formData.title.trim()} added`);
      }

      await loadData();
      onDataChange();
      setIsDialogOpen(false);
      resetForm();
    } catch (err) {
      toast.error(`Could not save the goal: ${(err as Error).message}`);
    }
  };

  const handleEdit = (goal: Goal) => {
    setEditingGoal(goal);
    setFormData({
      title: goal.title,
      description: goal.description || '',
      targetAmount: goal.targetAmount.toString(),
      currentAmount: goal.currentAmount.toString(),
      deadline: goal.deadline.split('T')[0],
      priority: goal.priority,
    });
    setIsDialogOpen(true);
  };

  const handleDelete = async (id: string) => {
    const goal = goals.find(g => g.id === id);
    const ok = await confirmAction({
      title: `Delete ${goal ? `“${goal.title}”` : 'this goal'}?`,
      description: goal ? `${formatCurrency(goal.currentAmount)} saved of ${formatCurrency(goal.targetAmount)}.` : undefined,
      confirmLabel: 'Delete goal',
      destructive: true,
    });
    if (!ok) return;
    try {
      await apiClient.deleteGoal(id);
      toast.success(goal ? `${goal.title} deleted` : 'Goal deleted');
      await loadData();
      onDataChange();
    } catch (err) {
      toast.error(`Could not delete the goal: ${(err as Error).message}`);
    }
  };

  const handleToggleStatus = async (goal: Goal) => {
    const newStatus = goal.status === 'active' ? 'paused' : 'active';
    try {
      await apiClient.updateGoal(goal.id, { status: newStatus });
      toast.success(newStatus === 'paused' ? `${goal.title} paused` : `${goal.title} resumed`);
      await loadData();
      onDataChange();
    } catch (err) {
      toast.error(`Could not update the goal: ${(err as Error).message}`);
    }
  };

  const handleAddFunds = async (goalId: string) => {
    if (!addFundsAmount || parseFloat(addFundsAmount) <= 0) {
      toast.error('Enter an amount greater than 0.');
      return;
    }

    const amount = parseFloat(addFundsAmount);
    const goal = goals.find(g => g.id === goalId);
    if (!goal) return;

    const newCurrent = goal.currentAmount + amount;
    const newStatus  = newCurrent >= goal.targetAmount ? 'completed' as const : goal.status;

    try {
      await apiClient.updateGoal(goalId, {
        current_amount: newCurrent,
        status:         newStatus,
      });
      if (newStatus === 'completed') toast.success(`${goal.title} reached its target`);
      else toast.success(`Added ${formatCurrency(amount)} to ${goal.title}`);
      await loadData();
      onDataChange();
      setAddFundsGoalId(null);
      setAddFundsAmount('');
    } catch (err) {
      toast.error(`Could not add the amount: ${(err as Error).message}`);
    }
  };

  const activeGoals = goals.filter(g => g.status === 'active');
  const completedGoals = goals.filter(g => g.status === 'completed');
  const pausedGoals = goals.filter(g => g.status === 'paused');

  const totalTargetAmount = activeGoals.reduce((sum, g) => sum + g.targetAmount, 0);
  const totalSavedAmount = activeGoals.reduce((sum, g) => sum + g.currentAmount, 0);
  const overallProgress = totalTargetAmount > 0 ? (totalSavedAmount / totalTargetAmount) * 100 : 0;

  return (
    <>
      <ControlPanel
        title="Savings goals"
        actions={
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm" onClick={resetForm}>
                  <Plus className="h-4 w-4" aria-hidden />
                  New
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>{editingGoal ? `Edit ${editingGoal.title}` : 'New savings goal'}</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <Label htmlFor="goalTitle">Goal</Label>
                    <Input id="goalTitle" value={formData.title} placeholder="For example, emergency fund" autoFocus
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })} />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="goalTarget">Target</Label>
                      <Input id="goalTarget" type="number" inputMode="decimal" step="0.01" min="0" value={formData.targetAmount}
                        onChange={(e) => setFormData({ ...formData, targetAmount: e.target.value })} />
                    </div>
                    <div>
                      <Label htmlFor="goalCurrent">Saved so far</Label>
                      <Input id="goalCurrent" type="number" inputMode="decimal" step="0.01" min="0" value={formData.currentAmount}
                        onChange={(e) => setFormData({ ...formData, currentAmount: e.target.value })} />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="goalDeadline">Deadline</Label>
                      <DatePicker id="goalDeadline" value={formData.deadline} placeholder="Pick a date"
                        onChange={(v) => setFormData({ ...formData, deadline: v })} />
                    </div>
                    <div>
                      <Label htmlFor="goalPriority">Priority</Label>
                      <Select value={formData.priority} onValueChange={(value: 'low' | 'medium' | 'high') => setFormData({ ...formData, priority: value })}>
                        <SelectTrigger id="goalPriority"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="low">Low</SelectItem>
                          <SelectItem value="medium">Medium</SelectItem>
                          <SelectItem value="high">High</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="goalDescription">Description</Label>
                    <Textarea id="goalDescription" rows={2} value={formData.description} placeholder="Optional"
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })} />
                  </div>

                  {formData.targetAmount && formData.deadline && (() => {
                    const target = parseFloat(formData.targetAmount) || 0;
                    const current = parseFloat(formData.currentAmount || '0');
                    const remaining = Math.max(0, target - current);
                    const daysLeft = Math.max(0, Math.ceil((new Date(formData.deadline).getTime() - Date.now()) / 86400000));
                    const dailyNeeded = daysLeft > 0 ? remaining / daysLeft : remaining;
                    const pace = financialInsights.dailySavings;
                    return (
                      <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5 rounded-md border bg-muted/40 p-3 text-sm">
                        <dt className="text-muted-foreground">Days to the deadline</dt>
                        <dd className="text-right tabular-nums">{daysLeft}</dd>
                        <dt className="text-muted-foreground">Save each day</dt>
                        <dd className="text-right tabular-nums">{formatCurrency(dailyNeeded)}</dd>
                        <dt className="text-muted-foreground">Save each month</dt>
                        <dd className="text-right tabular-nums">{formatCurrency(dailyNeeded * 30)}</dd>
                        {pace > 0 && (
                          <>
                            <dt className="text-muted-foreground">Your pace, last 30 days</dt>
                            <dd className="text-right tabular-nums">{formatCurrency(pace)} a day</dd>
                            <dd className={`col-span-2 pt-1 ${pace >= dailyNeeded ? 'text-green-700 dark:text-green-400' : 'text-amber-700 dark:text-amber-400'}`}>
                              {pace >= dailyNeeded ? 'On track at your current pace.' : `Save ${formatCurrency(dailyNeeded - pace)} more a day to reach it in time.`}
                            </dd>
                          </>
                        )}
                      </dl>
                    );
                  })()}

                  <DialogFooter className="gap-2 pt-2">
                    <Button type="button" variant="secondary" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
                    <Button type="submit">{editingGoal ? 'Save goal' : 'Create goal'}</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
        }
      />

      <PageBody>
      {!loaded ? (
        <div className="space-y-4" role="status" aria-label="Loading">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-28 rounded-lg" />)}
          </div>
          <Skeleton className="h-72 rounded-lg" />
        </div>
      ) : (<>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Scorecard label="Active goals" value={String(activeGoals.length)} delta={<p className="text-xs text-muted-foreground">{completedGoals.length} completed, {pausedGoals.length} paused</p>} />
          <Scorecard label="Saved" value={formatCurrency(totalSavedAmount)} delta={<p className="text-xs text-muted-foreground">{overallProgress.toFixed(1)}% of {formatCurrency(totalTargetAmount)}</p>} />
          <Scorecard
            label={`${financialInsights.dailySavings < 0 ? 'Overspent' : 'Saved'} per day, last 30 days`}
            value={formatCurrency(Math.abs(financialInsights.dailySavings))}
          />
        </div>

        {goals.length === 0 ? (
          <Sheet>
            <div className="px-6 py-16 text-center">
              <p className="font-medium">No savings goals</p>
              <p className="mt-1 text-sm text-muted-foreground">Set a target and a deadline to see the daily amount you need to save.</p>
              <Button className="mt-4" onClick={() => { resetForm(); setIsDialogOpen(true); }}>
                <Plus className="h-4 w-4" aria-hidden />
                New goal
              </Button>
            </div>
          </Sheet>
        ) : (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
            {([
              ['Active', activeGoals],
              ['Paused', pausedGoals],
              ['Completed', completedGoals],
            ] as const).map(([stage, list]) => (
              <div key={stage} className="rounded-lg bg-muted/60 p-2 dark:bg-muted/30">
                <div className="flex items-baseline justify-between px-2 pb-2 pt-1">
                  <h2 className="text-sm font-semibold">
                    {stage} <span className="font-normal text-muted-foreground">({list.length})</span>
                  </h2>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {formatCurrency(list.reduce((s, g) => s + g.currentAmount, 0))}
                  </span>
                </div>
                <div className="space-y-2">
                  {list.length === 0 && <p className="px-2 pb-2 text-xs text-muted-foreground">No {stage.toLowerCase()} goals.</p>}
                  {list.map(goal => {
                    const insights = getGoalInsights(goal);
                    const stars = goal.priority === 'high' ? 3 : goal.priority === 'medium' ? 2 : 1;
                    return (
                      <article key={goal.id} className="rounded-md border bg-card p-3 shadow-sm">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="truncate text-sm font-semibold">{goal.title}</h3>
                            {goal.description && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{goal.description}</p>}
                          </div>
                          <span className="flex shrink-0" aria-label={`${goal.priority} priority`} title={`${goal.priority} priority`}>
                            {[1, 2, 3].map(n => (
                              <Star key={n} className={`h-3.5 w-3.5 ${n <= stars ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40'}`} aria-hidden />
                            ))}
                          </span>
                        </div>

                        <div className="mt-3">
                          <div className="flex items-baseline justify-between text-xs">
                            <span className="text-sm font-semibold tabular-nums">{formatCurrency(goal.currentAmount)}</span>
                            <span className="tabular-nums text-muted-foreground">of {formatCurrency(goal.targetAmount)}</span>
                          </div>
                          <Progress value={stage === 'Completed' ? 100 : insights.progress} className="mt-1.5 h-1.5" />
                        </div>

                        {stage === 'Active' && (
                          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                            <dt className="text-muted-foreground">Needed a day</dt>
                            <dd className="text-right tabular-nums">{formatCurrency(insights.dailySavingsNeeded)}</dd>
                            <dt className="text-muted-foreground">Needed a month</dt>
                            <dd className="text-right tabular-nums">{formatCurrency(insights.monthlySavingsNeeded)}</dd>
                            <dt className="text-muted-foreground">At current pace</dt>
                            <dd className="text-right tabular-nums">
                              {insights.daysNeededAtCurrentRate === Infinity ? 'Not saving' : `${insights.daysNeededAtCurrentRate} days`}
                            </dd>
                          </dl>
                        )}

                        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                          {stage === 'Completed' ? (
                            <Tag tone="green">Completed {formatDateDhaka(goal.updatedAt)}</Tag>
                          ) : (
                            <>
                              <span className={`flex items-center gap-1 ${insights.isOverdue ? 'font-medium text-red-600 dark:text-red-400' : 'text-muted-foreground'}`}>
                                <Clock className="h-3.5 w-3.5" aria-hidden />
                                {insights.isOverdue ? 'Overdue' : `${insights.daysRemaining} days left`}
                              </span>
                              {stage === 'Active' && (
                                <Tag tone={insights.isOnTrack ? 'green' : 'amber'}>
                                  {insights.isOnTrack
                                    ? 'On track'
                                    : insights.dailyCutNeeded > 0 ? `Save ${formatCurrency(insights.dailyCutNeeded)} more a day` : 'Behind'}
                                </Tag>
                              )}
                            </>
                          )}
                        </div>

                        {addFundsGoalId === goal.id ? (
                          <div className="mt-3 flex items-center gap-2">
                            <Input
                              type="number"
                              step="0.01"
                              aria-label={`Amount to add to ${goal.title}`}
                              placeholder="Amount"
                              value={addFundsAmount}
                              onChange={(e) => setAddFundsAmount(e.target.value)}
                              className="h-8 flex-1"
                              autoFocus
                            />
                            <Button size="sm" onClick={() => handleAddFunds(goal.id)}>Add</Button>
                            <Button size="sm" variant="ghost" onClick={() => { setAddFundsGoalId(null); setAddFundsAmount(''); }}>Cancel</Button>
                          </div>
                        ) : (
                          <div className="mt-3 flex items-center gap-1 border-t pt-2">
                            {stage === 'Active' && <Button size="sm" onClick={() => setAddFundsGoalId(goal.id)}>Add funds</Button>}
                            {stage === 'Paused' && <Button size="sm" variant="secondary" onClick={() => handleToggleStatus(goal)}>Resume</Button>}
                            <div className="ml-auto flex gap-0.5">
                              {stage === 'Active' && (
                                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => handleToggleStatus(goal)} aria-label={`Pause ${goal.title}`}>
                                  <PauseCircle className="h-4 w-4" />
                                </Button>
                              )}
                              {stage !== 'Completed' && (
                                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => handleEdit(goal)} aria-label={`Edit ${goal.title}`}>
                                  <Edit className="h-4 w-4" />
                                </Button>
                              )}
                              <Button size="icon" variant="ghost" className="h-8 w-8 text-red-600 hover:text-red-700 dark:text-red-400" onClick={() => handleDelete(goal.id)} aria-label={`Delete ${goal.title}`}>
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </>)}
      </PageBody>
    </>
  );
}
