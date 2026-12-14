import { Toaster } from 'sonner';
import { AppRoutes } from './routes/AppRoutes';
import { ErrorBoundary } from './components/ui/ErrorBoundary';

export default function App() {
  return (
    <ErrorBoundary>
      <AppRoutes />
      <Toaster theme="dark" richColors position="bottom-right" />
    </ErrorBoundary>
  );
}