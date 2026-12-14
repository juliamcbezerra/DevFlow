import { Toaster } from 'sonner';
import { AppRoutes } from './routes/AppRoutes';

export default function App() {
  return (
    <>
      <AppRoutes />
      <Toaster theme="dark" richColors position="bottom-right" />
    </>
  );
}