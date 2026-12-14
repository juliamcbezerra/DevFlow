import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, Outlet } from 'react-router-dom';

// Pages - Auth (code-split)
const LoginPage = lazy(() => import('../pages/Login'));
const SignupPage = lazy(() => import('../pages/Signup'));
const VerificationSentPage = lazy(() => import('../pages/VerificationSentPage'));
const VerifyEmailPage = lazy(() => import('../pages/VerifyEmailPage'));
const ResetPasswordPage = lazy(() => import('../pages/ResetPasswordPage'));

// Pages - App (code-split)
const FeedPage = lazy(() => import('../pages/Feed'));
const ProfilePage = lazy(() => import('../pages/ProfilePage'));
const SettingsPage = lazy(() => import('../pages/Settings'));
const PostDetailsPage = lazy(() => import('../pages/PostDetails'));
const ChatPage = lazy(() => import('../pages/ChatPage'));
const SearchPage = lazy(() => import('../pages/SearchPage'));
const ProjectPage = lazy(() => import('../pages/Project'));
const ProjectsPage = lazy(() => import('../pages/Explore'));
const CommunityPage = lazy(() => import('../pages/Community'));
const NotFoundPage = lazy(() => import('../pages/NotFoundPage'));

const PageLoader = () => (
  <div className="min-h-screen bg-zinc-950 flex items-center justify-center text-zinc-100">
    <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-violet-500" />
  </div>
);

// Components
import { Navbar } from '../components/layout/Navbar';
import { PrivateRoute } from './PrivateRoute';
import { OnboardingGuard } from './OnboardingGuard'; // 💥 NOVO IMPORT

// Layout para páginas que têm Navbar
const PrivateLayout = () => (
  <>
    <Navbar />
    <Outlet />
  </>
);

export function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
      {/* --- ROTAS PÚBLICAS (Autenticação e Recuperação) --- */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<SignupPage />} />
      <Route path="/signup" element={<Navigate to="/register" replace />} />
      
      {/* Rotas de Fluxo de Verificação */}
      <Route path="/verification-sent" element={<VerificationSentPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />

      {/* Rota de Fluxo de Senha */}
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      {/* --- ROTAS PRIVADAS (Requer Login) --- */}
      <Route element={<PrivateRoute />}>
        
        {/* 💥 Onboarding (Usando o Guard) */}
        <Route path="/onboarding" element={<OnboardingGuard />} />

        {/* Rotas com Navbar (Layout) */}
        <Route element={<PrivateLayout />}>
            
            {/* Feed & Home */}
            <Route path="/feed" element={<FeedPage />} />
            <Route path="/" element={<Navigate to="/feed" replace />} />

            {/* Perfil & Configs */}
            <Route path="/profile/:username" element={<ProfilePage />} />
            <Route path="/settings" element={<SettingsPage />} />

            {/* Posts & Interação */}
            <Route path="/post/:id" element={<PostDetailsPage />} />
            <Route path="/search" element={<SearchPage />} />
            
            {/* Chat */}
            <Route path="/chat" element={<ChatPage />} />

            {/* Projetos */}
            <Route path="/projects/:id" element={<ProjectPage />} />
            <Route path="/projects" element={<ProjectsPage />} />

            {/* Comunidade */}
            <Route path="/community" element={<CommunityPage />} />

        </Route>

      </Route>

      {/* Rota de Catch-all / 404 */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    </Suspense>
  );
}