import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import ErrorBoundary from './components/ErrorBoundary';
import Navbar from './components/layout/Navbar';
import ProtectedRoute from './components/layout/ProtectedRoute';
import { Role } from './types';

// Pages
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import DashboardPage from './pages/DashboardPage';
import MedicineListPage from './pages/MedicineListPage';
import MedicineNewPage from './pages/MedicineNewPage';
import MedicineDetailPage from './pages/MedicineDetailPage';
import TransferPage from './pages/TransferPage';
import ReceivePage from './pages/ReceivePage';
import DeliverPage from './pages/DeliverPage';
import TelemetryPage from './pages/TelemetryPage';
import RecallPage from './pages/RecallPage';
import ProvenancePage from './pages/ProvenancePage';
import GatewayListPage from './pages/GatewayListPage';
import GatewayRegisterPage from './pages/GatewayRegisterPage';
import NotFoundPage from './pages/NotFoundPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function AuthenticatedLayout() {
  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <Outlet />
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public routes */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            {/* Authenticated routes */}
            <Route
              element={
                <ProtectedRoute>
                  <AuthenticatedLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/medicines" element={<MedicineListPage />} />
              <Route
                path="/medicines/new"
                element={
                  <ProtectedRoute roles={[Role.MANUFACTURER]}>
                    <MedicineNewPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/medicines/:id" element={<MedicineDetailPage />} />
              <Route
                path="/transfer"
                element={
                  <ProtectedRoute roles={[Role.MANUFACTURER, Role.LOGISTICS]}>
                    <TransferPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/receive"
                element={
                  <ProtectedRoute roles={[Role.PHARMACY]}>
                    <ReceivePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/deliver"
                element={
                  <ProtectedRoute roles={[Role.PHARMACY]}>
                    <DeliverPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/telemetry"
                element={
                  <ProtectedRoute roles={[Role.MANUFACTURER, Role.LOGISTICS]}>
                    <TelemetryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/recall"
                element={
                  <ProtectedRoute roles={[Role.REGULATOR, Role.MANUFACTURER]}>
                    <RecallPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/provenance/:id" element={<ProvenancePage />} />
              <Route
                path="/gateways"
                element={
                  <ProtectedRoute roles={[Role.MANUFACTURER, Role.LOGISTICS, Role.REGULATOR]}>
                    <GatewayListPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/gateways/new"
                element={
                  <ProtectedRoute roles={[Role.MANUFACTURER, Role.LOGISTICS]}>
                    <GatewayRegisterPage />
                  </ProtectedRoute>
                }
              />
            </Route>

            {/* Redirects & 404 */}
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </BrowserRouter>
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 4000,
            style: { fontSize: '14px' },
          }}
        />
      </AuthProvider>
    </QueryClientProvider>
    </ErrorBoundary>
  );
}
