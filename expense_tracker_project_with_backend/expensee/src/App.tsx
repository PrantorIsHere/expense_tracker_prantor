import { useEffect } from 'react';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import AuthGuard from './components/AuthGuard';
import { ConfirmDialogHost } from './components/ConfirmDialog';
import Index from './components/pages/Index';
import NotFound from './components/pages/NotFound';
import { getUserSettingsSync as getSettings } from '@/lib/storage';
import { applyAppearance, applyTheme } from '@/lib/appearance';

const queryClient = new QueryClient();

const App = () => {
  useEffect(() => {
    const applySavedTheme = () => applyTheme(getSettings().theme || 'light');

    applySavedTheme();
    applyAppearance();

    // Follow the operating system when the theme is "system"
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      if (getSettings().theme === 'system') applySavedTheme();
    };
    mediaQuery.addEventListener('change', handleChange);

    // Settings are cached in localStorage; cacheSettings() fires a storage event in this tab too
    const handleStorage = (e: StorageEvent) => {
      if (e.key?.includes('settings')) applySavedTheme();
      if (e.key?.includes('appearance')) applyAppearance();
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      mediaQuery.removeEventListener('change', handleChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <ConfirmDialogHost />
        <BrowserRouter>
          <AuthGuard>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </AuthGuard>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;
