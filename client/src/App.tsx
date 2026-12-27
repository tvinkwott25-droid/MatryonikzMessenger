import { Switch, Route, Redirect } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Messenger from "@/pages/messenger";
import Login from "@/pages/login";
import Register from "@/pages/register";
import NotFound from "@/pages/not-found";
import AccountPage from "@/pages/account";
import P2PConnect from "@/pages/p2p-connect";
import { AuthContext, createAuthState, useAuth } from "@/hooks/use-auth";
import { LanguageProvider } from "@/lib/i18n";

function AuthGuard({ children }: { children: React.ReactNode }) {
  const { currentUser, sessionVerified } = useAuth();
  if (!sessionVerified) return null;
  if (!currentUser) return <Redirect to="/login" />;
  return <>{children}</>;
}

function Router() {
  const { currentUser, sessionVerified } = useAuth();

  if (!sessionVerified) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <Switch>
      <Route path="/login">
        {currentUser ? <Redirect to="/" /> : <Login />}
      </Route>
      <Route path="/register">
        {currentUser ? <Redirect to="/" /> : <Register />}
      </Route>
      <Route path="/connect">{<P2PConnect />}</Route>
      <Route path="/account/:userId">
        <AuthGuard>
          <AccountPage />
        </AuthGuard>
      </Route>
      <Route path="/">
        <AuthGuard>
          <Messenger />
        </AuthGuard>
      </Route>
      <Route component={NotFound} />
    </Switch>
  );
}

function AppWithAuth() {
  const authState = createAuthState();

  return (
    <AuthContext.Provider value={authState}>
      <Router />
    </AuthContext.Provider>
  );
}

function App() {
  return (
    <LanguageProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Toaster />
          <AppWithAuth />
        </TooltipProvider>
      </QueryClientProvider>
    </LanguageProvider>
  );
}

export default App;
