import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Avatar as ErpAvatar, ControlPanel, PageBody, Sheet, Tag } from '@/components/erp';
import { confirmAction } from '@/components/ConfirmDialog';
import PhotoField from '@/components/PhotoField';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { getUsers, getTransactions, formatCurrency } from '@/lib/storage';
import { formatDateDhaka } from '@/lib/dhakaTime';
import { apiClient } from '@/lib/api';
import { registerUser, deleteUser, getCurrentSession, isAdmin, getAllUsers } from '@/lib/auth';
import { User } from '@/types';
import { Transaction } from '@/components/types';
import { AuthUser } from '@/types/auth';
import { UserPlus, Edit2, Trash2 } from 'lucide-react';

interface UsersTabProps {
  onDataChange: () => void;
  /** Rendered inside another page (Settings): no control panel or page padding. */
  embedded?: boolean;
}

export default function UsersTab({ onDataChange, embedded }: UsersTabProps) {
  const [financialUsers, setFinancialUsers] = useState<User[]>([]);
  const [accountUsers, setAccountUsers] = useState<AuthUser[]>([]);
  const [isAddFinancialDialogOpen, setIsAddFinancialDialogOpen] = useState(false);
  const [isAddAccountDialogOpen, setIsAddAccountDialogOpen] = useState(false);
  const [editingFinancialUser, setEditingFinancialUser] = useState<User | null>(null);
  const emptyPerson = { name: '', email: '', phone: '', avatar: null as string | null };
  const [financialFormData, setFinancialFormData] = useState(emptyPerson);
  const [accountFormData, setAccountFormData] = useState({
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: 'user' as 'admin' | 'user'
  });
  const [loading, setLoading] = useState(true);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  const currentSession = getCurrentSession();
  const isAdminUser = isAdmin();

  useEffect(() => {
    let isMounted = true;
    
    const loadData = async () => {
      try {
        setLoading(true);
        
        // Load financial users and transactions
        const [loadedFinancialUsers, loadedTransactions] = await Promise.all([
          getUsers(),
          getTransactions()
        ]);
        if (isMounted) {
          setFinancialUsers(loadedFinancialUsers);
          setTransactions(loadedTransactions as Transaction[]);
        }
        
        // Only load account users if user is admin
        if (isAdminUser) {
          const loadedAccountUsers = await getAllUsers();
          if (isMounted) {
            setAccountUsers(loadedAccountUsers);
          }
        } else {
          if (isMounted) {
            setAccountUsers([]);
          }
        }
      } catch (error) {
        console.error('Error loading users:', error);
        if (isMounted) {
          toast.error('Could not load users. Reload the page to try again.');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadData();

    return () => {
      isMounted = false;
    };
  }, [isAdminUser]);

  const handleFinancialUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!financialFormData.name.trim()) {
      toast.error('Enter a name.');
      return;
    }

    try {
      if (editingFinancialUser) {
        await apiClient.updateFinancialUser(editingFinancialUser.id, financialFormData);
        toast.success(`${financialFormData.name.trim()} saved`);
      } else {
        await apiClient.createFinancialUser(financialFormData);
        toast.success(`${financialFormData.name.trim()} added`);
      }
      setIsAddFinancialDialogOpen(false);
      setEditingFinancialUser(null);
      setFinancialFormData(emptyPerson);
      const updatedUsers = await getUsers();
      setFinancialUsers(updatedUsers);
      onDataChange();
    } catch (e) {
      toast.error('Could not save. Try again.');
    }
  };

  const handleAccountUserSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!isAdminUser) {
      toast.error('Only admins can add account users.');
      return;
    }
    if (!accountFormData.username.trim()) {
      toast.error('Enter a username.');
      return;
    }
    if (!accountFormData.email.trim()) {
      toast.error('Enter an email.');
      return;
    }
    if (accountFormData.password.length < 6) {
      toast.error('Use at least 6 characters for the password.');
      return;
    }
    if (accountFormData.password !== accountFormData.confirmPassword) {
      toast.error('The passwords do not match.');
      return;
    }

    try {
      registerUser(
        accountFormData.username,
        accountFormData.email,
        accountFormData.password,
        accountFormData.role
      );
      
      setAccountFormData({
        username: '',
        email: '',
        password: '',
        confirmPassword: '',
        role: 'user'
      });
      setIsAddAccountDialogOpen(false);
      setAccountUsers(getAllUsers());
      toast.success(`${accountFormData.username.trim()} can now sign in`);
      onDataChange();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not create the account user.');
    }
  };

  const handleEditFinancialUser = (user: User) => {
    setEditingFinancialUser(user);
    setFinancialFormData({
      name: user.name,
      email: user.email || '',
      phone: user.phone || '',
      avatar: user.avatar ?? null,
    });
  };

  const handleDeleteFinancialUser = async (user: User) => {
    if (transactions.some(t => t.userId === user.id)) {
      toast.error('People with transactions cannot be deleted.');
      return;
    }
    const ok = await confirmAction({ title: `Delete ${user.name}?`, confirmLabel: 'Delete', destructive: true });
    if (!ok) return;
    try {
      await apiClient.deleteFinancialUser(user.id);
      setFinancialUsers(await getUsers());
      toast.success(`${user.name} deleted`);
      onDataChange();
    } catch (e) {
      toast.error('Could not delete. Try again.');
    }
  };

  const handleDeleteAccountUser = async (userId: string, username: string) => {
    if (!isAdminUser) {
      toast.error('Only admins can delete account users.');
      return;
    }
    if (userId === currentSession?.userId) {
      toast.error('You cannot delete your own account.');
      return;
    }
    const ok = await confirmAction({
      title: `Delete ${username}?`,
      description: 'They will no longer be able to sign in.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    try {
      deleteUser(userId);
      setAccountUsers(getAllUsers());
      toast.success(`${username} deleted`);
      onDataChange();
    } catch (error) {
      toast.error('Could not delete the account user.');
    }
  };

  const getFinancialUserTransactionCount = (userId: string): number => {
    return transactions.filter(t => t.userId === userId).length;
  };

  const getFinancialUserTransactionTotal = (userId: string): number => {
    return transactions
      .filter(t => t.userId === userId)
      .reduce((sum, t) => sum + (t.type === 'income' ? t.amount : -t.amount), 0);
  };

  if (loading) {
    return (
      <>
        {!embedded && <ControlPanel title="Users" />}
        <PageBody className={embedded ? 'p-0 md:p-0' : undefined}>
          <p className="py-10 text-center text-sm text-muted-foreground" role="status">Loading users…</p>
        </PageBody>
      </>
    );
  }

  const personForm = (idPrefix: string) => (
    <>
      <PhotoField
        name={financialFormData.name}
        value={financialFormData.avatar}
        // Functional update: the photo is resized asynchronously while the name may still change.
        onChange={avatar => setFinancialFormData(prev => ({ ...prev, avatar }))}
      />
      <div>
        <Label htmlFor={`${idPrefix}Name`}>Name</Label>
        <Input
          id={`${idPrefix}Name`}
          value={financialFormData.name}
          onChange={(e) => { const name = e.target.value; setFinancialFormData(prev => ({ ...prev, name })); }}
          required
          autoFocus
        />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor={`${idPrefix}Email`}>Email</Label>
          <Input
            id={`${idPrefix}Email`}
            type="email"
            value={financialFormData.email}
            onChange={(e) => { const email = e.target.value; setFinancialFormData(prev => ({ ...prev, email })); }}
            placeholder="Optional"
          />
        </div>
        <div>
          <Label htmlFor={`${idPrefix}Phone`}>Phone</Label>
          <Input
            id={`${idPrefix}Phone`}
            value={financialFormData.phone}
            onChange={(e) => { const phone = e.target.value; setFinancialFormData(prev => ({ ...prev, phone })); }}
            placeholder="Optional"
          />
        </div>
      </div>
    </>
  );

  return (
    <>
      {!embedded && <ControlPanel title="Users" />}
      <PageBody className={embedded ? 'p-0 md:p-0' : undefined}>
        <Tabs defaultValue="financial" className="w-full">
          {isAdminUser && (
            <TabsList className="w-full">
              <TabsTrigger value="financial">Financial users</TabsTrigger>
              <TabsTrigger value="accounts">Account users</TabsTrigger>
            </TabsList>
          )}

          <TabsContent value="financial" className={isAdminUser ? 'mt-4' : 'mt-0'}>
            <Sheet
              title={<>Financial users <span className="font-normal text-muted-foreground">({financialUsers.length})</span></>}
              note="People you tag on transactions and loans"
              actions={
                <Button size="sm" onClick={() => { setFinancialFormData(emptyPerson); setIsAddFinancialDialogOpen(true); }}>
                  <UserPlus className="h-4 w-4" aria-hidden />
                  New
                </Button>
              }
              bodyClassName="overflow-x-auto"
            >
              {financialUsers.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-4">Name</TableHead>
                      <TableHead className="hidden md:table-cell">Contact</TableHead>
                      <TableHead className="text-right">Transactions</TableHead>
                      <TableHead className="text-right">Net</TableHead>
                      <TableHead className="hidden sm:table-cell">Added</TableHead>
                      <TableHead className="pr-3 text-right"><span className="sr-only">Actions</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {financialUsers.map((user) => {
                      const transactionCount = getFinancialUserTransactionCount(user.id);
                      const netBalance = getFinancialUserTransactionTotal(user.id);
                      return (
                        <TableRow key={user.id}>
                          <TableCell className="pl-4">
                            <span className="flex items-center gap-3">
                              <ErpAvatar name={user.name} src={user.avatar} />
                              <span className="font-medium">{user.name}</span>
                            </span>
                          </TableCell>
                          <TableCell className="hidden text-sm md:table-cell">
                            {user.email || user.phone ? (
                              <>
                                {user.email && <span className="block">{user.email}</span>}
                                {user.phone && <span className="block text-muted-foreground">{user.phone}</span>}
                              </>
                            ) : <span className="text-muted-foreground">—</span>}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{transactionCount}</TableCell>
                          <TableCell className={`text-right font-medium tabular-nums ${netBalance < 0 ? 'text-red-600 dark:text-red-400' : netBalance > 0 ? 'text-green-700 dark:text-green-400' : ''}`}>
                            {netBalance > 0 ? '+' : netBalance < 0 ? '-' : ''}{formatCurrency(Math.abs(netBalance))}
                          </TableCell>
                          <TableCell className="hidden whitespace-nowrap tabular-nums text-muted-foreground sm:table-cell">
                            {user.createdAt ? formatDateDhaka(user.createdAt) : '—'}
                          </TableCell>
                          <TableCell className="pr-3">
                            <div className="flex justify-end gap-0.5">
                              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleEditFinancialUser(user)}
                                aria-label={`Edit ${user.name}`} title="Edit">
                                <Edit2 className="h-4 w-4" />
                              </Button>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-red-600 hover:text-red-700 dark:text-red-400"
                                onClick={() => handleDeleteFinancialUser(user)}
                                disabled={transactionCount > 0}
                                aria-label={`Delete ${user.name}`}
                                title={transactionCount > 0 ? 'People with transactions cannot be deleted' : 'Delete'}>
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              ) : (
                <div className="px-4 py-10 text-center">
                  <p className="font-medium">No financial users yet</p>
                  <p className="mt-1 text-sm text-muted-foreground">Add a person to tag them on transactions and loans.</p>
                </div>
              )}
            </Sheet>

            <Dialog open={isAddFinancialDialogOpen} onOpenChange={setIsAddFinancialDialogOpen}>
              <DialogContent className="max-w-md">
                <DialogHeader><DialogTitle>New financial user</DialogTitle></DialogHeader>
                <form onSubmit={handleFinancialUserSubmit} className="space-y-4">
                  {personForm('new')}
                  <DialogFooter className="gap-2 pt-2">
                    <Button type="button" variant="secondary" onClick={() => setIsAddFinancialDialogOpen(false)}>Cancel</Button>
                    <Button type="submit">Add user</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>

            <Dialog open={!!editingFinancialUser} onOpenChange={(open) => !open && setEditingFinancialUser(null)}>
              <DialogContent className="max-w-md">
                <DialogHeader><DialogTitle>Edit {editingFinancialUser?.name}</DialogTitle></DialogHeader>
                <form onSubmit={handleFinancialUserSubmit} className="space-y-4">
                  {personForm('edit')}
                  <DialogFooter className="gap-2 pt-2">
                    <Button type="button" variant="secondary" onClick={() => setEditingFinancialUser(null)}>Cancel</Button>
                    <Button type="submit">Save changes</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </TabsContent>

          {isAdminUser && (
            <TabsContent value="accounts" className="mt-4">
              <Sheet
                title={<>Account users <span className="font-normal text-muted-foreground">({accountUsers.length})</span></>}
                note="People who can sign in"
                actions={
                  <Button size="sm" onClick={() => setIsAddAccountDialogOpen(true)}>
                    <UserPlus className="h-4 w-4" aria-hidden />
                    New
                  </Button>
                }
                bodyClassName="overflow-x-auto"
              >
                {accountUsers.length > 0 ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="pl-4">Username</TableHead>
                        <TableHead className="hidden sm:table-cell">Email</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead className="hidden sm:table-cell">Joined</TableHead>
                        <TableHead className="pr-3 text-right"><span className="sr-only">Actions</span></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {accountUsers.map((user) => (
                        <TableRow key={user.id}>
                          <TableCell className="pl-4">
                            <span className="flex items-center gap-3">
                              <ErpAvatar name={user.username} />
                              <span className="font-medium">{user.username}</span>
                              {user.id === currentSession?.userId && <span className="text-xs text-muted-foreground">(you)</span>}
                            </span>
                          </TableCell>
                          <TableCell className="hidden sm:table-cell">{user.email}</TableCell>
                          <TableCell><Tag tone={user.role === 'admin' ? 'violet' : 'gray'}>{user.role === 'admin' ? 'Admin' : 'User'}</Tag></TableCell>
                          <TableCell className="hidden whitespace-nowrap tabular-nums text-muted-foreground sm:table-cell">
                            {user.createdAt ? formatDateDhaka(user.createdAt) : '—'}
                          </TableCell>
                          <TableCell className="pr-3 text-right">
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-red-600 hover:text-red-700 dark:text-red-400"
                              onClick={() => handleDeleteAccountUser(user.id, user.username)}
                              disabled={user.id === currentSession?.userId}
                              aria-label={`Delete ${user.username}`}
                              title={user.id === currentSession?.userId ? 'You cannot delete your own account' : 'Delete'}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <p className="px-4 py-10 text-center text-sm text-muted-foreground">No account users.</p>
                )}
              </Sheet>

              <Dialog open={isAddAccountDialogOpen} onOpenChange={setIsAddAccountDialogOpen}>
                <DialogContent className="max-w-md">
                  <DialogHeader><DialogTitle>New account user</DialogTitle></DialogHeader>
                  <form onSubmit={handleAccountUserSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <Label htmlFor="username">Username</Label>
                        <Input id="username" value={accountFormData.username} autoComplete="off" required autoFocus
                          onChange={(e) => setAccountFormData({ ...accountFormData, username: e.target.value })} />
                      </div>
                      <div>
                        <Label htmlFor="role">Role</Label>
                        <Select value={accountFormData.role} onValueChange={(value: 'admin' | 'user') => setAccountFormData({ ...accountFormData, role: value })}>
                          <SelectTrigger id="role"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="user">User</SelectItem>
                            <SelectItem value="admin">Admin</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div>
                      <Label htmlFor="accountEmail">Email</Label>
                      <Input id="accountEmail" type="email" value={accountFormData.email} required
                        onChange={(e) => setAccountFormData({ ...accountFormData, email: e.target.value })} />
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <Label htmlFor="password">Password</Label>
                        <Input id="password" type="password" value={accountFormData.password} autoComplete="new-password" required
                          onChange={(e) => setAccountFormData({ ...accountFormData, password: e.target.value })} />
                      </div>
                      <div>
                        <Label htmlFor="confirmPassword">Confirm password</Label>
                        <Input id="confirmPassword" type="password" value={accountFormData.confirmPassword} autoComplete="new-password" required
                          onChange={(e) => setAccountFormData({ ...accountFormData, confirmPassword: e.target.value })} />
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">At least 6 characters.</p>
                    <DialogFooter className="gap-2 pt-2">
                      <Button type="button" variant="secondary" onClick={() => setIsAddAccountDialogOpen(false)}>Cancel</Button>
                      <Button type="submit">Create user</Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            </TabsContent>
          )}
        </Tabs>
      </PageBody>
    </>
  );
}
