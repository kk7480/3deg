import React from "react";
import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { AuthProvider, useAuth } from "@/lib/auth";
import Login from "@/pages/Login";
import Home from "@/pages/Home";
import Dashboard from "@/pages/Dashboard";
import Deals from "@/pages/Deals";
import DealDetail from "@/pages/DealDetail";
import Owners from "@/pages/Owners";
import OwnerBook from "@/pages/OwnerBook";
import FrictionRadar from "@/pages/FrictionRadar";
import Prospect from "@/pages/threedeg/Prospect";
import { ProspectLists, ProspectListDetail } from "@/pages/threedeg/Lists";
import { SequencesIndex, SequenceDetail } from "@/pages/threedeg/Sequences";
import Signals from "@/pages/threedeg/Signals";
import OutreachSettings from "@/pages/threedeg/OutreachSettings";
import FaultLineMap from "@/pages/threedeg/FaultLineMap";

import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function Splash() {
  return <div className="min-h-[100dvh] bg-background" />;
}

/** Access-code gate: the code screen until the session cookie is valid. */
function SignInPage() {
  const { status } = useAuth();
  if (status === "loading") return <Splash />;
  if (status === "in") return <Redirect to="/dashboard" />;
  return <Login />;
}

function HomeRedirect() {
  const { status } = useAuth();
  if (status === "loading") return <Splash />;
  if (status === "in") return <Redirect to="/dashboard" />;
  return <Home />;
}

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const { status } = useAuth();
  if (status === "loading") return <Splash />;
  if (status === "out") return <Login />;
  return <Component />;
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <TooltipProvider>
          <Switch>
            <Route path="/" component={HomeRedirect} />
            <Route path="/sign-in/*?" component={SignInPage} />
            <Route path="/sign-up/*?" component={SignInPage} />
            
            <Route path="/dashboard"><ProtectedRoute component={Dashboard} /></Route>
            <Route path="/deals"><ProtectedRoute component={Deals} /></Route>
            <Route path="/deals/:dealId"><ProtectedRoute component={DealDetail} /></Route>
            <Route path="/owners"><ProtectedRoute component={Owners} /></Route>
            <Route path="/owners/:ownerId"><ProtectedRoute component={OwnerBook} /></Route>
            <Route path="/friction-radar"><ProtectedRoute component={FrictionRadar} /></Route>
            <Route path="/deals/:dealId/fault-lines"><ProtectedRoute component={FaultLineMap} /></Route>

            {/* 3 Degrees — prospecting & outreach */}
            <Route path="/3deg"><ProtectedRoute component={Prospect} /></Route>
            <Route path="/3deg/search/:searchId"><ProtectedRoute component={Prospect} /></Route>
            <Route path="/3deg/lists"><ProtectedRoute component={ProspectLists} /></Route>
            <Route path="/3deg/lists/:listId"><ProtectedRoute component={ProspectListDetail} /></Route>
            <Route path="/3deg/sequences"><ProtectedRoute component={SequencesIndex} /></Route>
            <Route path="/3deg/sequences/:sequenceId"><ProtectedRoute component={SequenceDetail} /></Route>
            <Route path="/3deg/signals"><ProtectedRoute component={Signals} /></Route>
            <Route path="/3deg/settings"><ProtectedRoute component={OutreachSettings} /></Route>

            <Route component={NotFound} />
          </Switch>
            <Toaster />
          </TooltipProvider>
        </AuthProvider>
      </QueryClientProvider>
    </WouterRouter>
  );
}

export default App;
