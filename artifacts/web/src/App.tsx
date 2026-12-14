import { useEffect, useRef } from "react";
import { ClerkProvider, SignIn, SignUp, Show, useClerk } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { shadcn } from "@clerk/themes";
import { Switch, Route, useLocation, Router as WouterRouter, Redirect } from "wouter";
import { QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";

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

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

if (!clerkPubKey) {
  throw new Error("Missing VITE_CLERK_PUBLISHABLE_KEY in .env file");
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: "hsl(0 100% 76.5%)", // coral
    colorForeground: "hsl(0 0% 100%)", // white
    colorMutedForeground: "hsl(222 20% 62.4%)", // muted
    colorDanger: "hsl(0 84.2% 60.2%)",
    colorBackground: "hsl(224 28.1% 10.4%)", // panel-surface
    colorInput: "hsl(222 27.1% 16.7%)", // border
    colorInputForeground: "hsl(0 0% 100%)",
    colorNeutral: "hsl(222 27.1% 16.7%)", // border
    fontFamily: "'Inter', sans-serif",
    borderRadius: "0.25rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-[#131722] rounded-md w-[440px] max-w-full overflow-hidden border border-[#1F2636] shadow-xl",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none border-t border-[#1F2636]",
    headerTitle: "text-white font-bold tracking-tight font-mono",
    headerSubtitle: "text-[#8E98B0]",
    socialButtonsBlockButtonText: "text-white font-medium",
    formFieldLabel: "text-[#8E98B0] font-mono text-xs tracking-widest uppercase",
    footerActionLink: "text-[#FF8F8F] hover:text-white transition-colors",
    footerActionText: "text-[#8E98B0]",
    dividerText: "text-[#8E98B0] bg-[#131722]",
    identityPreviewEditButton: "text-[#FF8F8F] hover:text-white",
    formFieldSuccessText: "text-[#FF8F8F]",
    alertText: "text-white",
    logoBox: "flex items-center justify-center mb-4",
    logoImage: "w-12 h-12",
    socialButtonsBlockButton: "border border-[#1F2636] hover:bg-[#2E364A] transition-colors",
    formButtonPrimary: "bg-white text-black hover:bg-gray-200 transition-colors font-mono tracking-widest uppercase font-bold text-xs py-3",
    formFieldInput: "bg-[#0B0E16] border-[#1F2636] text-white focus:border-[#FF8F8F] focus:ring-[#FF8F8F]",
    footerAction: "flex items-center justify-center",
    dividerLine: "bg-[#1F2636]",
    alert: "bg-[#0B0E16] border-[#1F2636]",
    otpCodeFieldInput: "bg-[#0B0E16] border-[#1F2636] text-white",
    formFieldRow: "mb-4",
    main: "p-8",
  },
};

function SignInPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4">
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </div>
  );
}

function SignUpPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4">
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </div>
  );
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const queryClient = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (
        prevUserIdRef.current !== undefined &&
        prevUserIdRef.current !== userId
      ) {
        queryClient.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, queryClient]);

  return null;
}

function HomeRedirect() {
  return (
    <>
      <Show when="signed-in">
        <Redirect to="/dashboard" />
      </Show>
      <Show when="signed-out">
        <Home />
      </Show>
    </>
  );
}

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  return (
    <>
      <Show when="signed-in">
        <Component />
      </Show>
      <Show when="signed-out">
        <Redirect to="/" />
      </Show>
    </>
  );
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: {
          start: {
            title: "Access Observatory",
            subtitle: "Enter your credentials to proceed",
          },
        },
        signUp: {
          start: {
            title: "Join Seismo",
            subtitle: "Register as a seismologist",
          },
        },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <TooltipProvider>
          <Switch>
            <Route path="/" component={HomeRedirect} />
            <Route path="/sign-in/*?" component={SignInPage} />
            <Route path="/sign-up/*?" component={SignUpPage} />
            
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
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkProviderWithRoutes />
    </WouterRouter>
  );
}

export default App;