import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeftRight, Download, Edit2, Laptop, Moon, Plus, Save, Sun, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { AccountAvatar, ControlPanel, Sheet } from '@/components/erp';
import BankPicker, { type BankChoice } from '@/components/BankPicker';
import DatePicker from '@/components/DatePicker';
import { confirmAction } from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  getSettings,
  saveSettings,
  getCategories,
  getAccounts,
  getTransactions,
  getUsers,
  getLoans,
  getGoals,
  exportAllData,
  importData,
  formatCurrency,
} from '@/lib/storage';
import { apiClient } from '@/lib/api';
import { getTransactionHistory, getRentHistory } from '@/lib/additionalInfoStorage';
import { SUPPORTED_CURRENCIES, formatCurrencyWithSettings } from '@/lib/currencyUtils';
import { findBankById, matchBank } from '@/lib/bankDirectory';
import { DATE_ORDERS, orderDate, toDateOrder } from '@/lib/dateFormat';
import { applyTheme, getAppearance, setAppearance, type Appearance, type Theme } from '@/lib/appearance';
import { createDhakaTimestamp, getDhakaDateInputValue } from '@/lib/dhakaTime';
import { cn } from '@/lib/utils';
import UsersTab from './UsersTab';
import { Category, Account } from '@/components/types';

interface SettingsPageProps {
  onDataChange: () => void;
  /** Section to open first: general, appearance, accounts, categories, users or backup. */
  initialSection?: string;
}

interface AppSettings {
  currency: string;
  dateFormat: string;
  theme: string;
  notifications: boolean;
  autoBackup: boolean;
  softwareName?: string;
}

type AccountForm = {
  name: string;
  type: Account['type'];
  accountNumber: string;
  initialBalance: string;
  color: string;
  bankId: string;
};

const EMPTY_ACCOUNT: AccountForm = { name: '', type: 'bank', accountNumber: '', initialBalance: '', color: '#4ECDC4', bankId: '' };

const ACCOUNT_TYPES: { value: Account['type']; label: string }[] = [
  { value: 'bank', label: 'Bank account' },
  { value: 'cash', label: 'Cash' },
  { value: 'mobile_wallet', label: 'Mobile wallet' },
  { value: 'credit_card', label: 'Credit card' },
  { value: 'savings', label: 'Savings' },
  { value: 'other', label: 'Other' },
];
const typeLabel = (type: string) => ACCOUNT_TYPES.find(t => t.value === type)?.label ?? type;

const SECTIONS = [
  { id: 'general', label: 'General' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'accounts', label: 'Accounts' },
  { id: 'categories', label: 'Categories' },
  { id: 'users', label: 'Users' },
  { id: 'backup', label: 'Backup' },
];

const balanceOf = (a: Account) => a.currentBalance ?? a.balance ?? 0;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function SettingsPage({ onDataChange, initialSection = 'general' }: SettingsPageProps) {
  const [section, setSection] = useState(SECTIONS.some(s => s.id === initialSection) ? initialSection : 'general');

  // General settings: edited copy and the last saved copy (for Save / Discard)
  const [settings, setSettings] = useState<AppSettings>({
    currency: 'USD', dateFormat: 'DMY', theme: 'light', notifications: true, autoBackup: false, softwareName: 'Expense Tracker',
  });
  const [savedSettings, setSavedSettings] = useState<AppSettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [appearance, setAppearanceState] = useState<Appearance>(getAppearance);

  const [categories, setCategories] = useState<Category[]>([]);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [editCategoryName, setEditCategoryName] = useState('');
  const [categoryUsage, setCategoryUsage] = useState<Record<string, number>>({});

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountDialog, setAccountDialog] = useState<'new' | 'edit' | null>(null);
  const [accountForm, setAccountForm] = useState<AccountForm>(EMPTY_ACCOUNT);
  const [editingAccount, setEditingAccount] = useState<string | null>(null);
  const [savingAccount, setSavingAccount] = useState(false);

  const [transferData, setTransferData] = useState({
    fromAccountId: '', toAccountId: '', amount: '', date: getDhakaDateInputValue(), notes: '',
  });
  const [transferSubmitting, setTransferSubmitting] = useState(false);
  const [transferError, setTransferError] = useState('');
  const transferRef = useRef<HTMLDivElement>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const [dataSummary, setDataSummary] = useState({
    transactions: 0, users: 0, categories: 0, accounts: 0, loans: 0, goals: 0, transactionHistory: 0, rentHistory: 0,
  });

  useEffect(() => {
    (async () => {
      await loadSettings();
      await loadCategories();
      await loadAccounts();
      await loadDataSummary();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadSettings = async () => {
    const loaded = await getSettings() as AppSettings;
    const next = { ...loaded, dateFormat: toDateOrder(loaded.dateFormat), softwareName: loaded.softwareName || 'Expense Tracker' };
    setSettings(next);
    setSavedSettings(next);
  };

  const loadCategories = async () => setCategories(await getCategories());
  const loadAccounts = async () => setAccounts(await getAccounts());

  const loadDataSummary = async () => {
    const [txns, usrs, cats, accs, lns, gls, txHistory, rentHist] = await Promise.all([
      getTransactions(), getUsers(), getCategories(), getAccounts(), getLoans(), getGoals(), getTransactionHistory(), getRentHistory(),
    ]);
    const usage: Record<string, number> = {};
    txns.forEach((t) => {
      const cid = t.categoryId || (t as unknown as { category_id?: string }).category_id;
      if (cid) usage[cid] = (usage[cid] || 0) + 1;
    });
    setCategoryUsage(usage);
    setDataSummary({
      transactions: txns.length, users: usrs.length, categories: cats.length, accounts: accs.length,
      loans: lns.length, goals: gls.length, transactionHistory: txHistory.length, rentHistory: rentHist.length,
    });
  };

  const refresh = async () => {
    await loadAccounts();
    await loadDataSummary();
    onDataChange();
  };

  /* ---------- general ---------- */

  const dirty = settings.softwareName !== savedSettings.softwareName
    || settings.currency !== savedSettings.currency
    || settings.dateFormat !== savedSettings.dateFormat;

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      const next = { ...settings, theme: savedSettings.theme };
      await saveSettings(next);
      setSavedSettings(next);
      toast.success('Settings saved');
      onDataChange();
    } finally {
      setSavingSettings(false);
    }
  };

  /* ---------- appearance (applies right away) ---------- */

  const changeTheme = async (theme: Theme) => {
    applyTheme(theme);
    const next = { ...savedSettings, theme };
    setSavedSettings(next);
    setSettings(s => ({ ...s, theme }));
    await saveSettings(next);
  };

  const changeAppearance = (change: Partial<Appearance>) => setAppearanceState(setAppearance(change));

  /* ---------- categories ---------- */

  const handleAddCategory = async () => {
    if (!newCategoryName.trim()) return;
    try {
      await apiClient.createCategory({ name: newCategoryName.trim() });
      toast.success(`Category “${newCategoryName.trim()}” added`);
      setNewCategoryName('');
      await loadCategories();
      await loadDataSummary();
      onDataChange();
    } catch (err) {
      toast.error((err as Error).message || 'Could not add the category');
    }
  };

  const handleSaveCategory = async () => {
    if (!editCategoryName.trim() || !editingCategory) return;
    try {
      await apiClient.updateCategory(editingCategory, { name: editCategoryName.trim() });
      toast.success('Category renamed');
      setEditingCategory(null);
      setEditCategoryName('');
      await loadCategories();
      await loadDataSummary();
      onDataChange();
    } catch (err) {
      toast.error((err as Error).message || 'Could not rename the category');
    }
  };

  const handleDeleteCategory = async (category: Category) => {
    const count = categoryUsage[category.id] || 0;
    const ok = await confirmAction({
      title: `Delete “${category.name}”?`,
      description: count > 0
        ? `${plural(count, 'transaction')} use this category. They are kept and shown as Uncategorized.`
        : 'No transactions use this category.',
      confirmLabel: 'Delete category',
      destructive: true,
    });
    if (!ok) return;
    try {
      await apiClient.deleteCategory(category.id);
      toast.success(`Category “${category.name}” deleted`);
      await loadCategories();
      await loadDataSummary();
      onDataChange();
    } catch (err) {
      toast.error((err as Error).message || 'Could not delete the category');
    }
  };

  /* ---------- accounts ---------- */

  /**
   * Applies a bank picker choice: fills the account name when it is empty or still the
   * previous bank's name, and sets the type to match.
   */
  const applyBankChoice = (form: AccountForm, choice: BankChoice): AccountForm => {
    const previous = findBankById(form.bankId);
    const nameIsAuto = !form.name.trim() || form.name === previous?.short || (form.bankId === 'cash' && form.name === 'Cash');
    if (choice.kind === 'cash') return { ...form, bankId: 'cash', type: 'cash', name: nameIsAuto ? 'Cash' : form.name };
    if (choice.kind === 'other') return { ...form, bankId: '', name: choice.name || form.name };
    return { ...form, bankId: choice.bank.id, type: choice.bank.type, name: nameIsAuto ? choice.bank.short : form.name };
  };

  const openNewAccount = () => {
    setAccountForm(EMPTY_ACCOUNT);
    setEditingAccount(null);
    setAccountDialog('new');
  };

  const openEditAccount = (acc: Account) => {
    setEditingAccount(acc.id);
    setAccountForm({
      name: acc.name,
      type: acc.type,
      accountNumber: acc.accountNumber || '',
      initialBalance: String(acc.initialBalance ?? 0),
      color: acc.color || '#4ECDC4',
      bankId: matchBank(acc.name, acc.bankName)?.id ?? (acc.type === 'cash' ? 'cash' : ''),
    });
    setAccountDialog('edit');
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountForm.name.trim()) {
      toast.error('Give the account a name.');
      return;
    }
    const payload = {
      name: accountForm.name.trim(),
      type: accountForm.type,
      account_number: accountForm.accountNumber.trim() || null,
      initial_balance: parseFloat(accountForm.initialBalance) || 0,
      color: accountForm.color,
      bank_name: findBankById(accountForm.bankId)?.name ?? null,
    };
    setSavingAccount(true);
    try {
      if (accountDialog === 'edit' && editingAccount) {
        await apiClient.updateAccount(editingAccount, payload);
        toast.success(`${payload.name} saved`);
      } else {
        await apiClient.createAccount(payload);
        toast.success(`${payload.name} added`);
      }
      setAccountDialog(null);
      await refresh();
    } catch (err) {
      toast.error((err as Error).message || 'Could not save the account');
    } finally {
      setSavingAccount(false);
    }
  };

  const handleDeleteAccount = async (acc: Account) => {
    const ok = await confirmAction({
      title: `Delete ${acc.name}?`,
      description: 'Its transactions are kept but no longer linked to an account.',
      confirmLabel: 'Delete account',
      destructive: true,
    });
    if (!ok) return;
    try {
      await apiClient.deleteAccount(acc.id);
      toast.success(`${acc.name} deleted`);
      await refresh();
    } catch (err) {
      toast.error((err as Error).message || 'Could not delete the account');
    }
  };

  /* ---------- transfers ---------- */

  const fromAccount = accounts.find(a => a.id === transferData.fromAccountId);
  const toAccount = accounts.find(a => a.id === transferData.toAccountId);
  const transferAmount = parseFloat(transferData.amount);

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setTransferError('');
    if (!fromAccount || !toAccount) return setTransferError('Choose both accounts.');
    if (fromAccount.id === toAccount.id) return setTransferError('Choose two different accounts.');
    if (!(transferAmount > 0)) return setTransferError('Enter an amount greater than 0.');

    setTransferSubmitting(true);
    try {
      await apiClient.transferFunds({
        from_account_id: fromAccount.id,
        to_account_id: toAccount.id,
        amount: transferAmount,
        date: createDhakaTimestamp(transferData.date || getDhakaDateInputValue()),
        notes: transferData.notes || undefined,
      });
      toast.success(`Moved ${formatCurrency(transferAmount)} from ${fromAccount.name} to ${toAccount.name}`);
      setTransferData({ fromAccountId: '', toAccountId: '', amount: '', date: getDhakaDateInputValue(), notes: '' });
      await refresh();
    } catch (err) {
      setTransferError(`The transfer failed: ${(err as Error).message}`);
    } finally {
      setTransferSubmitting(false);
    }
  };

  const startTransferFrom = (acc: Account) => {
    const other = accounts.find(a => a.id !== acc.id);
    setTransferData(prev => ({
      ...prev,
      fromAccountId: acc.id,
      toAccountId: prev.toAccountId && prev.toAccountId !== acc.id ? prev.toAccountId : other?.id || '',
    }));
    transferRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  /* ---------- backup ---------- */

  const handleExportData = async () => {
    try {
      await exportAllData();
      toast.success('Backup downloaded');
    } catch {
      toast.error('Could not create the backup. Try again.');
    }
  };

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const ok = await confirmAction({
      title: 'Replace all data with this backup?',
      description: `Accounts, transactions, loans, goals, categories, users, settings and additional info are replaced by the contents of ${file.name}. Download a backup first if you may need the current data.`,
      confirmLabel: 'Replace data',
      destructive: true,
    });
    if (!ok) return;
    try {
      await importData(file);
      toast.success('Backup restored');
      await loadSettings();
      await loadCategories();
      await refresh();
    } catch {
      toast.error('Could not read that file. Choose a backup downloaded from this app.');
    }
  };

  /* ---------- render ---------- */

  const today = getDhakaDateInputValue();
  const totals = {
    all: accounts.reduce((s, a) => s + balanceOf(a), 0),
    bank: accounts.filter(a => a.type === 'bank' || a.type === 'savings').reduce((s, a) => s + balanceOf(a), 0),
    cash: accounts.filter(a => a.type === 'cash').reduce((s, a) => s + balanceOf(a), 0),
    wallet: accounts.filter(a => a.type === 'mobile_wallet').reduce((s, a) => s + balanceOf(a), 0),
  };

  return (
    <>
      <ControlPanel title="Settings" />
      <Tabs value={section} onValueChange={setSection} orientation="vertical" className="flex flex-col md:flex-row">
        <TabsList className="h-auto shrink-0 overflow-x-auto bg-card px-2 pt-2 md:min-h-[calc(100vh-6.5rem)] md:w-52 md:flex-col md:items-stretch md:gap-0.5 md:border-b-0 md:border-r md:p-2">
          {SECTIONS.map(s => (
            <TabsTrigger
              key={s.id}
              value={s.id}
              className="md:mb-0 md:w-full md:justify-start md:rounded-md md:border-transparent md:data-[state=active]:border-transparent md:data-[state=active]:bg-accent md:data-[state=active]:text-accent-foreground"
            >
              {s.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <div className="min-w-0 flex-1 p-4 md:p-6">
          {/* General */}
          <TabsContent value="general" className="mt-0 max-w-3xl space-y-4">
            <Sheet
              title="General"
              actions={
                <div className="flex items-center gap-2">
                  {dirty && <span className="text-xs text-muted-foreground">Unsaved changes</span>}
                  <Button size="sm" variant="ghost" disabled={!dirty || savingSettings} onClick={() => setSettings(savedSettings)}>Discard</Button>
                  <Button size="sm" disabled={!dirty || savingSettings} onClick={handleSaveSettings}>
                    <Save className="h-4 w-4" aria-hidden />
                    {savingSettings ? 'Saving…' : 'Save'}
                  </Button>
                </div>
              }
            >
              <div className="px-4">
                <SettingRow title="Name on documents" description="Printed on vouchers and statements." htmlFor="softwareName">
                  <Input
                    id="softwareName"
                    value={settings.softwareName || ''}
                    onChange={(e) => setSettings({ ...settings, softwareName: e.target.value })}
                  />
                </SettingRow>
                <SettingRow
                  title="Currency"
                  description={<>Amounts look like <span className="font-medium tabular-nums text-foreground">{formatCurrencyWithSettings(1234.5, settings.currency)}</span></>}
                  htmlFor="currency"
                >
                  <Select value={settings.currency} onValueChange={(value) => setSettings({ ...settings, currency: value })}>
                    <SelectTrigger id="currency"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {SUPPORTED_CURRENCIES.map((currency) => (
                        <SelectItem key={currency.code} value={currency.code}>
                          {currency.name} ({currency.symbol})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </SettingRow>
                <SettingRow
                  title="Date order"
                  description={<>Today is shown as <span className="font-medium tabular-nums text-foreground">{orderDate(today.slice(8, 10), today.slice(5, 7), today.slice(0, 4), toDateOrder(settings.dateFormat))}</span></>}
                  htmlFor="dateOrder"
                >
                  <Select value={toDateOrder(settings.dateFormat)} onValueChange={(value) => setSettings({ ...settings, dateFormat: value })}>
                    <SelectTrigger id="dateOrder"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {DATE_ORDERS.map(order => <SelectItem key={order.value} value={order.value}>{order.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </SettingRow>
              </div>
            </Sheet>
          </TabsContent>

          {/* Appearance */}
          <TabsContent value="appearance" className="mt-0 max-w-3xl space-y-4">
            <Sheet title="Appearance" note="Applies right away">
              <div className="px-4">
                <SettingRow title="Theme" description="System follows your device's light or dark setting.">
                  <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Theme">
                    {([
                      ['light', 'Light', Sun],
                      ['dark', 'Dark', Moon],
                      ['system', 'System', Laptop],
                    ] as const).map(([value, label, Icon]) => {
                      const selected = (savedSettings.theme || 'light') === value;
                      return (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => changeTheme(value)}
                          className={cn(
                            'flex flex-col items-center gap-2 rounded-md border p-2 text-xs transition-colors hover:bg-muted',
                            selected && 'border-primary ring-1 ring-primary',
                          )}
                        >
                          <ThemePreview mode={value} />
                          <span className="flex items-center gap-1"><Icon className="h-3.5 w-3.5" aria-hidden />{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </SettingRow>
                <SettingRow title="Text size" description="Saved on this device.">
                  <Segmented
                    label="Text size"
                    value={appearance.textSize}
                    onChange={(textSize) => changeAppearance({ textSize })}
                    options={[
                      { value: 'default', label: <span className="text-[13px]">Default</span> },
                      { value: 'large', label: <span className="text-[15px]">Large</span> },
                      { value: 'xlarge', label: <span className="text-[17px]">Extra large</span> },
                    ]}
                  />
                </SettingRow>
                <SettingRow title="Contrast" description="High makes secondary text darker and borders stronger. Saved on this device.">
                  <Segmented
                    label="Contrast"
                    value={appearance.contrast}
                    onChange={(contrast) => changeAppearance({ contrast })}
                    options={[
                      { value: 'standard', label: 'Standard' },
                      { value: 'high', label: 'High' },
                    ]}
                  />
                </SettingRow>
              </div>
            </Sheet>
          </TabsContent>

          {/* Accounts */}
          <TabsContent value="accounts" className="mt-0 space-y-4">
            <section className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border lg:grid-cols-4" aria-label="Balances">
              {([
                ['All accounts', totals.all],
                ['Bank', totals.bank],
                ['Cash', totals.cash],
                ['Mobile wallets', totals.wallet],
              ] as const).map(([label, value]) => (
                <div key={label} className="bg-card p-4">
                  <p className="text-sm text-muted-foreground">{label}</p>
                  <p className={cn('mt-1 text-xl font-semibold tabular-nums', value < 0 && 'text-red-600 dark:text-red-400')}>{formatCurrency(value)}</p>
                </div>
              ))}
            </section>

            <Sheet
              title={<>Accounts <span className="font-normal text-muted-foreground">({accounts.length})</span></>}
              actions={<Button size="sm" onClick={openNewAccount}><Plus className="h-4 w-4" aria-hidden />New account</Button>}
            >
              {accounts.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <p className="font-medium">No accounts yet</p>
                  <p className="mt-1 text-sm text-muted-foreground">Add an account to track its balance.</p>
                  <Button size="sm" className="mt-4" onClick={openNewAccount}><Plus className="h-4 w-4" aria-hidden />New account</Button>
                </div>
              ) : (
                <ul className="divide-y">
                  {accounts.map(acc => (
                    <li key={acc.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <AccountAvatar name={acc.name} bankName={acc.bankName} color={acc.color} size="lg" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{acc.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {typeLabel(acc.type)}
                          {acc.accountNumber ? `, #${acc.accountNumber}` : ''}
                          {`, opening ${formatCurrency(acc.initialBalance ?? 0)}`}
                        </p>
                      </div>
                      <p className={cn('text-right font-semibold tabular-nums', balanceOf(acc) < 0 && 'text-red-600 dark:text-red-400')}>
                        {formatCurrency(balanceOf(acc))}
                      </p>
                      <div className="flex gap-0.5">
                        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => startTransferFrom(acc)} aria-label={`Transfer from ${acc.name}`} title="Transfer">
                          <ArrowLeftRight className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openEditAccount(acc)} aria-label={`Edit ${acc.name}`} title="Edit">
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" className="h-8 w-8 text-red-600 hover:text-red-700 dark:text-red-400" onClick={() => handleDeleteAccount(acc)} aria-label={`Delete ${acc.name}`} title="Delete">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Sheet>

            <div ref={transferRef}>
              <Sheet title="Transfer between accounts" note="The total stays the same">
                <form onSubmit={handleTransfer} className="space-y-4 p-4">
                  <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-[1fr_auto_1fr]">
                    <div>
                      <Label htmlFor="transferFrom">From</Label>
                      <AccountSelect id="transferFrom" accounts={accounts} value={transferData.fromAccountId} disabledId={transferData.toAccountId}
                        onChange={(id) => setTransferData({ ...transferData, fromAccountId: id })} />
                    </div>
                    <Button type="button" variant="ghost" size="icon" className="justify-self-center"
                      onClick={() => setTransferData(prev => ({ ...prev, fromAccountId: prev.toAccountId, toAccountId: prev.fromAccountId }))}
                      aria-label="Swap the accounts" title="Swap">
                      <ArrowLeftRight className="h-4 w-4" />
                    </Button>
                    <div>
                      <Label htmlFor="transferTo">To</Label>
                      <AccountSelect id="transferTo" accounts={accounts} value={transferData.toAccountId} disabledId={transferData.fromAccountId}
                        onChange={(id) => setTransferData({ ...transferData, toAccountId: id })} />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <div>
                      <Label htmlFor="transferAmount">Amount</Label>
                      <Input id="transferAmount" type="number" inputMode="decimal" step="0.01" min="0"
                        value={transferData.amount} onChange={(e) => setTransferData({ ...transferData, amount: e.target.value })} />
                    </div>
                    <div>
                      <Label htmlFor="transferDate">Date</Label>
                      <DatePicker id="transferDate" value={transferData.date} onChange={(v) => setTransferData({ ...transferData, date: v || getDhakaDateInputValue() })} />
                    </div>
                    <div>
                      <Label htmlFor="transferNote">Note</Label>
                      <Input id="transferNote" value={transferData.notes} placeholder="For example, ATM withdrawal"
                        onChange={(e) => setTransferData({ ...transferData, notes: e.target.value })} />
                    </div>
                  </div>
                  {fromAccount && toAccount && transferAmount > 0 && fromAccount.id !== toAccount.id && (
                    <dl className="max-w-md space-y-1 rounded-md border bg-muted/40 p-3 text-sm">
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted-foreground">{fromAccount.name} after</dt>
                        <dd className={cn('tabular-nums', balanceOf(fromAccount) - transferAmount < 0 && 'text-red-600 dark:text-red-400')}>
                          {formatCurrency(balanceOf(fromAccount) - transferAmount)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted-foreground">{toAccount.name} after</dt>
                        <dd className="tabular-nums">{formatCurrency(balanceOf(toAccount) + transferAmount)}</dd>
                      </div>
                    </dl>
                  )}
                  {transferError && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{transferError}</p>}
                  <Button type="submit" disabled={transferSubmitting || accounts.length < 2}>
                    <ArrowLeftRight className="h-4 w-4" aria-hidden />
                    {transferSubmitting ? 'Transferring…' : 'Transfer'}
                  </Button>
                </form>
              </Sheet>
            </div>
          </TabsContent>

          {/* Categories */}
          <TabsContent value="categories" className="mt-0 max-w-3xl space-y-4">
            <Sheet title={<>Categories <span className="font-normal text-muted-foreground">({categories.length})</span></>}>
              <form
                className="flex items-end gap-2 border-b p-4"
                onSubmit={(e) => { e.preventDefault(); handleAddCategory(); }}
              >
                <div className="flex-1">
                  <Label htmlFor="newCategory">New category</Label>
                  <Input id="newCategory" value={newCategoryName} onChange={(e) => setNewCategoryName(e.target.value)} />
                </div>
                <Button type="submit" disabled={!newCategoryName.trim()}><Plus className="h-4 w-4" aria-hidden />Add</Button>
              </form>
              {categories.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-muted-foreground">No categories yet.</p>
              ) : (
                <ul className="divide-y">
                  {categories.map(category => {
                    const count = categoryUsage[category.id] || 0;
                    const editing = editingCategory === category.id;
                    return (
                      <li key={category.id} className="flex items-center gap-3 px-4 py-2.5">
                        <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: category.color || '#9ca3af' }} aria-hidden />
                        {editing ? (
                          <form className="flex flex-1 items-center gap-2" onSubmit={(e) => { e.preventDefault(); handleSaveCategory(); }}>
                            <Input value={editCategoryName} onChange={(e) => setEditCategoryName(e.target.value)} className="h-8" aria-label="Category name" autoFocus />
                            <Button type="submit" size="sm">Save</Button>
                            <Button type="button" size="sm" variant="ghost" onClick={() => setEditingCategory(null)}>Cancel</Button>
                          </form>
                        ) : (
                          <>
                            <span className="min-w-0 flex-1 truncate">{category.name}</span>
                            <span className="text-xs tabular-nums text-muted-foreground">{plural(count, 'transaction')}</span>
                            <div className="flex gap-0.5">
                              <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Rename ${category.name}`} title="Rename"
                                onClick={() => { setEditingCategory(category.id); setEditCategoryName(category.name); }}>
                                <Edit2 className="h-4 w-4" />
                              </Button>
                              <Button size="icon" variant="ghost" className="h-8 w-8 text-red-600 hover:text-red-700 dark:text-red-400" aria-label={`Delete ${category.name}`} title="Delete"
                                onClick={() => handleDeleteCategory(category)}>
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Sheet>
          </TabsContent>

          {/* Users */}
          <TabsContent value="users" className="mt-0">
            <UsersTab onDataChange={onDataChange} embedded />
          </TabsContent>

          {/* Backup */}
          <TabsContent value="backup" className="mt-0 max-w-3xl space-y-4">
            <Sheet title="Backup" note="Every record for the signed-in user, in one JSON file">
              <dl className="grid grid-cols-2 gap-px border-b bg-border sm:grid-cols-4">
                {([
                  ['Accounts', dataSummary.accounts],
                  ['Transactions', dataSummary.transactions],
                  ['Users', dataSummary.users],
                  ['Categories', dataSummary.categories],
                  ['Loans', dataSummary.loans],
                  ['Goals', dataSummary.goals],
                  ['Transaction history', dataSummary.transactionHistory],
                  ['Rent history', dataSummary.rentHistory],
                ] as const).map(([label, value]) => (
                  <div key={label} className="bg-card px-4 py-3">
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="mt-0.5 text-lg font-semibold tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="flex flex-wrap items-center gap-2 p-4">
                <Button onClick={handleExportData}><Download className="h-4 w-4" aria-hidden />Download backup</Button>
                <Button variant="secondary" onClick={() => importRef.current?.click()}><Upload className="h-4 w-4" aria-hidden />Restore from file</Button>
                <input ref={importRef} type="file" accept=".json,application/json" className="hidden" onChange={handleImportFile} aria-label="Backup file" />
              </div>
              <p className="border-t px-4 py-3 text-xs text-muted-foreground">
                Restoring replaces all current data with the file's contents and recalculates account balances.
              </p>
            </Sheet>
          </TabsContent>
        </div>
      </Tabs>

      {/* New / edit account */}
      <Dialog open={accountDialog !== null} onOpenChange={(open) => !open && setAccountDialog(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{accountDialog === 'edit' ? `Edit ${accountForm.name || 'account'}` : 'New account'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveAccount} className="space-y-4">
            <div>
              <Label htmlFor="accBank">Bank or wallet</Label>
              <BankPicker id="accBank" value={accountForm.bankId} onChange={(choice) => setAccountForm(f => applyBankChoice(f, choice))} />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="accName">Account name</Label>
                <Input id="accName" value={accountForm.name} onChange={(e) => setAccountForm({ ...accountForm, name: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="accType">Type</Label>
                <Select value={accountForm.type} onValueChange={(val: Account['type']) => setAccountForm({ ...accountForm, type: val })}>
                  <SelectTrigger id="accType"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {ACCOUNT_TYPES.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="accInitBal">Opening balance</Label>
                <Input id="accInitBal" type="number" inputMode="decimal" step="0.01" value={accountForm.initialBalance}
                  onChange={(e) => setAccountForm({ ...accountForm, initialBalance: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="accNum">Account number</Label>
                <Input id="accNum" value={accountForm.accountNumber} placeholder="Optional"
                  onChange={(e) => setAccountForm({ ...accountForm, accountNumber: e.target.value })} />
              </div>
            </div>
            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setAccountDialog(null)} disabled={savingAccount}>Cancel</Button>
              <Button type="submit" disabled={savingAccount}>
                {savingAccount ? 'Saving…' : accountDialog === 'edit' ? 'Save account' : 'Add account'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* ---------- building blocks ---------- */

function SettingRow({ title, description, htmlFor, children }: { title: string; description?: ReactNode; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="grid gap-3 border-b py-4 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] sm:items-center sm:gap-6">
      <div>
        {htmlFor ? <Label htmlFor={htmlFor}>{title}</Label> : <p className="text-sm font-medium leading-none">{title}</p>}
        {description && <p className="mt-1.5 text-sm text-muted-foreground">{description}</p>}
      </div>
      <div>{children}</div>
    </div>
  );
}

function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex rounded-md border bg-muted/50 p-0.5" role="radiogroup" aria-label={label}>
      {options.map(option => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'flex h-9 flex-1 items-center justify-center rounded px-2 text-sm transition-colors',
            value === option.value ? 'bg-card font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** A small drawing of the app in light, dark or split (system) colors. */
function ThemePreview({ mode }: { mode: 'light' | 'dark' | 'system' }) {
  const pane = (dark: boolean) => (
    <div className={cn('flex h-full flex-1 flex-col', dark ? 'bg-[#121722]' : 'bg-[#eef0f3]')}>
      <div className={cn('h-2.5', dark ? 'bg-[#0b0f17]' : 'bg-[#1f3150]')} />
      <div className="flex-1 space-y-1 p-1.5">
        <div className={cn('h-3 rounded-sm', dark ? 'bg-[#1b2230]' : 'bg-white')} />
        <div className={cn('h-3 rounded-sm', dark ? 'bg-[#1b2230]' : 'bg-white')} />
        <div className="h-1.5 w-1/2 rounded-sm bg-[#0e8a8f]" />
      </div>
    </div>
  );
  return (
    <div className="flex h-14 w-full overflow-hidden rounded border" aria-hidden>
      {mode === 'system' ? <>{pane(false)}{pane(true)}</> : pane(mode === 'dark')}
    </div>
  );
}

function AccountSelect({ id, accounts, value, disabledId, onChange }: {
  id: string;
  accounts: Account[];
  value: string;
  disabledId?: string;
  onChange: (id: string) => void;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id}><SelectValue placeholder="Choose an account" /></SelectTrigger>
      <SelectContent>
        {accounts.map(acc => (
          <SelectItem key={acc.id} value={acc.id} disabled={acc.id === disabledId}>
            <span className="flex w-full items-center gap-2">
              <AccountAvatar name={acc.name} bankName={acc.bankName} color={acc.color} size="xs" />
              <span className="truncate">{acc.name}</span>
              <span className="ml-auto pl-3 text-xs tabular-nums text-muted-foreground">{formatCurrency(balanceOf(acc))}</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
