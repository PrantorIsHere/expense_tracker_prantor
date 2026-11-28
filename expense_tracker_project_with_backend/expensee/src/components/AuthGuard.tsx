import { useEffect, useState } from 'react';
import { getCurrentSession, isAuthenticated } from '@/lib/auth';
import { AuthSession } from '@/types/auth';
import LoginPage from './LoginPage';

interface AuthGuardProps {
  children: React.ReactNode;
}

export default function AuthGuard({ children }: AuthGuardProps) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const checkAuth = () => {
      if (isAuthenticated()) {
        const currentSession = getCurrentSession();
        setSession(currentSession);
      } else {
        setSession(null);
      }
      setIsLoading(false);
    };

    checkAuth();
    
    // Check auth status periodically
    const interval = setInterval(checkAuth, 60000); // Check every minute
    
    return () => clearInterval(interval);
  }, []);

  const handleAuthSuccess = (newSession: AuthSession) => {
    setSession(newSession);
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-3 bg-page text-sm text-muted-foreground" role="status">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-primary" aria-hidden />
        Loading…
      </div>
    );
  }

  if (!session) {
    return <LoginPage onAuthSuccess={handleAuthSuccess} />;
  }

  return <>{children}</>;
}