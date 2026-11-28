import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Avatar as ErpAvatar, Tag } from '@/components/erp';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getCurrentSession, logoutUser, updateUserProfile, changePassword } from '@/lib/auth';
import { KeyRound, LogOut, UserPen } from 'lucide-react';

export default function UserHeader() {
  const [isProfileDialogOpen, setIsProfileDialogOpen] = useState(false);
  const [isPasswordDialogOpen, setIsPasswordDialogOpen] = useState(false);
  const [profileData, setProfileData] = useState({ username: '', email: '' });
  const [passwordData, setPasswordData] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const session = getCurrentSession();
  if (!session) return null;

  const handleLogout = () => {
    logoutUser();
    window.location.reload();
  };

  const openProfile = () => {
    setProfileData({ username: session.username, email: session.email });
    setError('');
    setIsProfileDialogOpen(true);
  };

  const openPassword = () => {
    setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
    setError('');
    setIsPasswordDialogOpen(true);
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!profileData.username.trim() || !profileData.email.trim()) return setError('Enter a username and an email.');
    setSaving(true);
    try {
      await updateUserProfile(session.userId, { username: profileData.username.trim(), email: profileData.email.trim() });
      setIsProfileDialogOpen(false);
      toast.success('Profile saved');
      // The header and menus read the cached session, so reload to show the new name.
      setTimeout(() => window.location.reload(), 600);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the profile.');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (passwordData.newPassword.length < 6) return setError('Use at least 6 characters for the new password.');
    if (passwordData.newPassword !== passwordData.confirmPassword) return setError('The new passwords do not match.');
    setSaving(true);
    try {
      await changePassword(session.userId, passwordData.currentPassword, passwordData.newPassword);
      setIsPasswordDialogOpen(false);
      toast.success('Password changed');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change the password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex h-9 items-center gap-2 rounded-md px-1.5 text-sm text-navbar-muted outline-none hover:bg-navbar-hover hover:text-navbar-foreground focus-visible:ring-2 focus-visible:ring-white/60"
            aria-label={`Account menu for ${session.username}`}
          >
            <ErpAvatar name={session.username} size="sm" />
            <span className="hidden max-w-32 truncate sm:inline">{session.username}</span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-60" align="end">
          <DropdownMenuLabel className="font-normal">
            <div className="flex items-center gap-3">
              <ErpAvatar name={session.username} />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{session.username}</p>
                <p className="truncate text-xs text-muted-foreground">{session.email}</p>
              </div>
              <Tag tone={session.role === 'admin' ? 'violet' : 'gray'} className="ml-auto">{session.role === 'admin' ? 'Admin' : 'User'}</Tag>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={openProfile}>
            <UserPen className="mr-2 h-4 w-4" aria-hidden />
            Edit profile
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={openPassword}>
            <KeyRound className="mr-2 h-4 w-4" aria-hidden />
            Change password
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={handleLogout}>
            <LogOut className="mr-2 h-4 w-4" aria-hidden />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={isProfileDialogOpen} onOpenChange={setIsProfileDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Edit profile</DialogTitle></DialogHeader>
          <form onSubmit={handleProfileSubmit} className="space-y-4">
            <div>
              <Label htmlFor="profileUsername">Username</Label>
              <Input id="profileUsername" autoComplete="username" value={profileData.username} autoFocus
                onChange={(e) => setProfileData({ ...profileData, username: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="profileEmail">Email</Label>
              <Input id="profileEmail" type="email" autoComplete="email" value={profileData.email}
                onChange={(e) => setProfileData({ ...profileData, email: e.target.value })} />
            </div>
            {error && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>}
            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setIsProfileDialogOpen(false)} disabled={saving}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={isPasswordDialogOpen} onOpenChange={setIsPasswordDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Change password</DialogTitle></DialogHeader>
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div>
              <Label htmlFor="currentPassword">Current password</Label>
              <Input id="currentPassword" type="password" autoComplete="current-password" value={passwordData.currentPassword} autoFocus
                onChange={(e) => setPasswordData({ ...passwordData, currentPassword: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="newPassword">New password</Label>
              <Input id="newPassword" type="password" autoComplete="new-password" value={passwordData.newPassword}
                onChange={(e) => setPasswordData({ ...passwordData, newPassword: e.target.value })} />
              <p className="mt-1 text-xs text-muted-foreground">At least 6 characters.</p>
            </div>
            <div>
              <Label htmlFor="confirmNewPassword">Confirm new password</Label>
              <Input id="confirmNewPassword" type="password" autoComplete="new-password" value={passwordData.confirmPassword}
                onChange={(e) => setPasswordData({ ...passwordData, confirmPassword: e.target.value })} />
            </div>
            {error && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>}
            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setIsPasswordDialogOpen(false)} disabled={saving}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Change password'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
