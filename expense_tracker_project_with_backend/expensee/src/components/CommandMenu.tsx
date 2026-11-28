import type { ComponentType } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Banknote,
  DatabaseBackup,
  Info,
  LayoutDashboard,
  Moon,
  Palette,
  Plus,
  Receipt,
  Settings,
  Sun,
  Target,
  Users,
  WalletCards,
} from 'lucide-react';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from '@/components/ui/command';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { AccountAvatar } from '@/components/erp';
import { getUserSettingsSync, saveSettings, formatCurrency } from '@/lib/storage';
import { applyTheme } from '@/lib/appearance';
import { useIsDark } from '@/lib/useIsDark';
import type { Account } from '@/components/types';

interface CommandMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Account[];
  onNavigate: (tab: string) => void;
  onNewTransaction: () => void;
  onOpenSettings: (section: string) => void;
  onAccountTransactions: (accountId: string) => void;
}

const PAGES: { id: string; label: string; icon: ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'transactions', label: 'Transactions', icon: Receipt },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'loans', label: 'Loans', icon: Banknote },
  { id: 'goals', label: 'Goals', icon: Target },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'additional', label: 'Additional info', icon: Info },
];

const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const matches = (value: string, search: string, keywords?: string[]) => {
  const q = normalize(search);
  if (!q) return 1;
  return [value, ...(keywords ?? [])].some(text => normalize(text).includes(q)) ? 1 : 0;
};

/** Ctrl+K / ⌘K menu: go to a page, start a common task or open an account. */
export default function CommandMenu({ open, onOpenChange, accounts, onNavigate, onNewTransaction, onOpenSettings, onAccountTransactions }: CommandMenuProps) {
  const dark = useIsDark();

  const run = (action: () => void) => {
    onOpenChange(false);
    action();
  };

  const toggleTheme = () => {
    const settings = getUserSettingsSync();
    const theme = dark ? 'light' : 'dark';
    applyTheme(theme);
    saveSettings({ ...settings, theme });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg overflow-hidden p-0">
        <DialogTitle className="sr-only">Go to a page or run a command</DialogTitle>
        <Command filter={matches} className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-item]]:gap-2.5 [&_[cmdk-item]]:py-2">
          <CommandInput placeholder="Search pages, actions and accounts" autoFocus />
          <CommandList className="max-h-[min(24rem,60vh)]">
            <CommandEmpty>Nothing matches that.</CommandEmpty>
            <CommandGroup heading="Actions">
              <CommandItem value="new transaction" keywords={['add', 'expense', 'income']} onSelect={() => run(onNewTransaction)}>
                <Plus className="h-4 w-4 text-muted-foreground" aria-hidden />New transaction
              </CommandItem>
              <CommandItem value="transfer between accounts" keywords={['move money']} onSelect={() => run(() => onOpenSettings('accounts'))}>
                <ArrowLeftRight className="h-4 w-4 text-muted-foreground" aria-hidden />Transfer between accounts
              </CommandItem>
              <CommandItem value="manage accounts" keywords={['bank', 'wallet', 'add account', 'new account']} onSelect={() => run(() => onOpenSettings('accounts'))}>
                <WalletCards className="h-4 w-4 text-muted-foreground" aria-hidden />Manage accounts
              </CommandItem>
              <CommandItem value="theme" keywords={[dark ? 'light mode' : 'dark mode', 'colors']} onSelect={() => run(toggleTheme)}>
                {dark ? <Sun className="h-4 w-4 text-muted-foreground" aria-hidden /> : <Moon className="h-4 w-4 text-muted-foreground" aria-hidden />}
                {dark ? 'Switch to light theme' : 'Switch to dark theme'}
              </CommandItem>
              <CommandItem value="appearance" keywords={['text size', 'contrast', 'bigger text']} onSelect={() => run(() => onOpenSettings('appearance'))}>
                <Palette className="h-4 w-4 text-muted-foreground" aria-hidden />Text size and contrast
              </CommandItem>
              <CommandItem value="backup" keywords={['export', 'download', 'restore', 'import']} onSelect={() => run(() => onOpenSettings('backup'))}>
                <DatabaseBackup className="h-4 w-4 text-muted-foreground" aria-hidden />Backup and restore
              </CommandItem>
            </CommandGroup>
            <CommandGroup heading="Pages">
              {PAGES.map(page => {
                const Icon = page.icon;
                return (
                  <CommandItem key={page.id} value={`page ${page.label}`} keywords={[page.label]} onSelect={() => run(() => onNavigate(page.id))}>
                    <Icon className="h-4 w-4 text-muted-foreground" aria-hidden />{page.label}
                  </CommandItem>
                );
              })}
            </CommandGroup>
            {accounts.length > 0 && (
              <CommandGroup heading="Accounts">
                {accounts.map(account => (
                  <CommandItem key={account.id} value={`account ${account.id}`} keywords={[account.name, account.bankName ?? '']}
                    onSelect={() => run(() => onAccountTransactions(account.id))}>
                    <AccountAvatar name={account.name} bankName={account.bankName} color={account.color} size="xs" />
                    {account.name}
                    <CommandShortcut className="tabular-nums tracking-normal">{formatCurrency(account.balance ?? account.currentBalance ?? 0)}</CommandShortcut>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
