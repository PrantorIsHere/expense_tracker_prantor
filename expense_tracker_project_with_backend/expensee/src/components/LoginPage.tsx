import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { loginUser, registerUser } from '@/lib/auth';
import { Session } from '@/types/auth';

interface LoginPageProps {
  onAuthSuccess: (session: Session) => void;
}

export default function LoginPage({ onAuthSuccess }: LoginPageProps) {
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loginData, setLoginData] = useState({ username: '', password: '' });
  const [registerData, setRegisterData] = useState({ name: '', username: '', email: '', password: '', confirmPassword: '' });

  const switchTab = (value: string) => {
    setTab(value as 'login' | 'register');
    setError('');
    setSuccess('');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');
    try {
      const session = await loginUser(loginData.username, loginData.password);
      onAuthSuccess(session);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Could not sign in. Check your username and password.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!registerData.username.trim()) return setError('Enter a username.');
    if (!registerData.email.trim()) return setError('Enter an email.');
    if (registerData.password.length < 6) return setError('Use at least 6 characters for the password.');
    if (registerData.password !== registerData.confirmPassword) return setError('The passwords do not match.');

    setIsLoading(true);
    try {
      const username = registerData.username.trim();
      await registerUser(username, registerData.email.trim(), registerData.password, 'user', registerData.name.trim() || undefined);
      setRegisterData({ name: '', username: '', email: '', password: '', confirmPassword: '' });
      setLoginData({ username, password: '' });
      setTab('login');
      setSuccess('Account created. Sign in with your new password.');
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Could not create the account.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-page">
      <header className="flex h-12 items-center bg-navbar px-4 text-navbar-foreground shadow-sm">
        <span className="text-[15px] font-semibold">Expense Tracker</span>
      </header>

      <main className="flex flex-1 items-start justify-center p-4 pt-[10vh]">
        <div className="w-full max-w-sm overflow-hidden rounded-lg border bg-card shadow-sm">
          <Tabs value={tab} onValueChange={switchTab}>
            <TabsList className="grid w-full grid-cols-2 px-3 pt-3">
              <TabsTrigger value="login">Sign in</TabsTrigger>
              <TabsTrigger value="register">Create account</TabsTrigger>
            </TabsList>

            <TabsContent value="login" className="mt-0">
              <form onSubmit={handleLogin} className="space-y-4 p-5">
                <div>
                  <Label htmlFor="username">Username</Label>
                  <Input id="username" autoComplete="username" autoFocus required value={loginData.username}
                    onChange={(e) => setLoginData({ ...loginData, username: e.target.value })} />
                </div>
                <div>
                  <Label htmlFor="password">Password</Label>
                  <Input id="password" type="password" autoComplete="current-password" required value={loginData.password}
                    onChange={(e) => setLoginData({ ...loginData, password: e.target.value })} />
                </div>
                {success && <p className="text-sm text-green-700 dark:text-green-400" role="status">{success}</p>}
                {error && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>}
                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading ? 'Signing in…' : 'Sign in'}
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="register" className="mt-0">
              <form onSubmit={handleRegister} className="space-y-4 p-5">
                <div>
                  <Label htmlFor="regName">Name</Label>
                  <Input id="regName" autoComplete="name" placeholder="Optional" value={registerData.name}
                    onChange={(e) => setRegisterData({ ...registerData, name: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="regUsername">Username</Label>
                    <Input id="regUsername" autoComplete="username" required value={registerData.username}
                      onChange={(e) => setRegisterData({ ...registerData, username: e.target.value })} />
                  </div>
                  <div>
                    <Label htmlFor="email">Email</Label>
                    <Input id="email" type="email" autoComplete="email" required value={registerData.email}
                      onChange={(e) => setRegisterData({ ...registerData, email: e.target.value })} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="regPassword">Password</Label>
                    <Input id="regPassword" type="password" autoComplete="new-password" required value={registerData.password}
                      onChange={(e) => setRegisterData({ ...registerData, password: e.target.value })} />
                  </div>
                  <div>
                    <Label htmlFor="confirmPassword">Confirm password</Label>
                    <Input id="confirmPassword" type="password" autoComplete="new-password" required value={registerData.confirmPassword}
                      onChange={(e) => setRegisterData({ ...registerData, confirmPassword: e.target.value })} />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">At least 6 characters.</p>
                {error && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>}
                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading ? 'Creating account…' : 'Create account'}
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        </div>
      </main>
    </div>
  );
}
