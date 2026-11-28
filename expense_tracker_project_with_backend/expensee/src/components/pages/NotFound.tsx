import { Button } from '@/components/ui/button';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col bg-page">
      <header className="flex h-12 items-center bg-navbar px-4 text-navbar-foreground shadow-sm">
        <span className="text-[15px] font-semibold">Expense Tracker</span>
      </header>
      <main className="flex flex-1 items-start justify-center p-6 pt-[15vh]">
        <div className="max-w-md space-y-4 rounded-lg border bg-card p-6">
          <div>
            <h1 className="text-xl font-semibold">Page not found</h1>
            <p className="mt-2 text-sm text-muted-foreground">There is no page at this address.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <a href="/">Go to the dashboard</a>
            </Button>
            <Button variant="secondary" onClick={() => window.history.back()}>
              Go back
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
