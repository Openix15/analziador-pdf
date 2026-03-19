import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import Home from "./pages/Home";
import PdfExtract from "./pages/PdfExtract";
import BankReconciliation from "./pages/BankReconciliation";
import Login from "./pages/Login";
import SetApiKey from "./pages/SetApiKey";
import Navbar from "./components/layout/Navbar";
import { AuthProvider, useAuth } from "@/auth/AuthContext";

const queryClient = new QueryClient();

function RequireAuth({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { isReady, user, error } = useAuth();

  if (!isReady) {
    return <div className="min-h-[calc(100vh-0px)] flex items-center justify-center">Cargando...</div>;
  }

  if (error) {
    return <div className="min-h-[calc(100vh-0px)] flex items-center justify-center">{error}</div>;
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return children;
}

function RequireNoAuth({ children }: { children: ReactNode }) {
  const { isReady, user } = useAuth();
  if (!isReady) return <div className="min-h-[calc(100vh-0px)] flex items-center justify-center">Cargando...</div>;
  if (user) return <Navigate to="/pdf-extract" replace />;
  return children;
}

const AppShell = () => {
  const location = useLocation();
  const showNavbar = location.pathname !== "/login";

  return (
    <>
      {showNavbar ? <Navbar /> : null}
      <Routes>
        <Route
          path="/login"
          element={
            <RequireNoAuth>
              <Login />
            </RequireNoAuth>
          }
        />
        <Route
          path="/"
          element={
            <RequireAuth>
              <Home />
            </RequireAuth>
          }
        />
        <Route
          path="/pdf-extract"
          element={
            <RequireAuth>
              <PdfExtract />
            </RequireAuth>
          }
        />
        <Route
          path="/conciliacion-bancaria"
          element={
            <RequireAuth>
              <BankReconciliation />
            </RequireAuth>
          }
        />
        <Route
          path="/keys"
          element={
            <RequireAuth>
              <SetApiKey />
            </RequireAuth>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <AuthProvider>
        <BrowserRouter>
          <AppShell />
        </BrowserRouter>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
