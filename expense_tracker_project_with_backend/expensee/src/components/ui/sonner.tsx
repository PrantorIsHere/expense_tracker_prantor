import { Toaster as Sonner, toast } from 'sonner';
import { useIsDark } from '@/lib/useIsDark';

type ToasterProps = React.ComponentProps<typeof Sonner>;

// Follows the app's own light/dark class (the app does not use next-themes).
const Toaster = ({ ...props }: ToasterProps) => {
  const dark = useIsDark();

  return (
    <Sonner
      theme={dark ? 'dark' : 'light'}
      position="bottom-right"
      closeButton
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            'group toast group-[.toaster]:bg-card group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-md',
          description: 'group-[.toast]:text-muted-foreground',
          actionButton: 'group-[.toast]:bg-primary group-[.toast]:text-primary-foreground',
          cancelButton: 'group-[.toast]:bg-muted group-[.toast]:text-muted-foreground',
        },
      }}
      {...props}
    />
  );
};

export { Toaster, toast };
