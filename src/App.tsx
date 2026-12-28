import {
  Authenticated,
  AuthLoading,
  Unauthenticated,
  useConvexAuth,
  useMutation,
} from "convex/react";
import { lazy, Suspense, useEffect } from "react";
import { Route, Routes } from "react-router";
import { api } from "../convex/_generated/api";
import { SignInForm } from "@/components/auth/SignInForm";
import { AppLayout } from "@/components/layout/AppLayout";
import { Skeleton } from "@/components/ui/skeleton";
import { Home } from "@/pages/Home";
import { Matches } from "@/pages/Matches";
import { MatchScout } from "@/pages/MatchScout";
import { PickLists } from "@/pages/PickLists";
import { Pit } from "@/pages/Pit";
import { PitForm } from "@/pages/PitForm";

const Teams = lazy(() =>
  import("@/pages/Teams").then((m) => ({ default: m.Teams })),
);
const Compare = lazy(() =>
  import("@/pages/Compare").then((m) => ({ default: m.Compare })),
);
const Predictor = lazy(() =>
  import("@/pages/Predictor").then((m) => ({ default: m.Predictor })),
);
const Alliance = lazy(() =>
  import("@/pages/Alliance").then((m) => ({ default: m.Alliance })),
);
const PickListBoard = lazy(() =>
  import("@/pages/PickListBoard").then((m) => ({ default: m.PickListBoard })),
);
const EventSetup = lazy(() =>
  import("@/pages/EventSetup").then((m) => ({ default: m.EventSetup })),
);

function RouteFallback() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-44 w-full" />
    </div>
  );
}

function EnsureRole() {
  const { isAuthenticated } = useConvexAuth();
  const ensureRole = useMutation(api.users.ensureRole);
  useEffect(() => {
    if (isAuthenticated) void ensureRole({});
  }, [isAuthenticated, ensureRole]);
  return null;
}

export default function App() {
  return (
    <>
      <AuthLoading>
        <div className="flex min-h-dvh items-center justify-center">
          <Skeleton className="h-32 w-80" />
        </div>
      </AuthLoading>
      <Unauthenticated>
        <SignInForm />
      </Unauthenticated>
      <Authenticated>
        <EnsureRole />
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route element={<AppLayout />}>
              <Route index element={<Home />} />
              <Route path="setup" element={<EventSetup />} />
              <Route path="teams" element={<Teams />} />
              <Route path="compare" element={<Compare />} />
              <Route path="predictor" element={<Predictor />} />
              <Route path="alliance" element={<Alliance />} />
              <Route path="pit" element={<Pit />} />
              <Route path="pit/:teamNumber" element={<PitForm />} />
              <Route path="matches" element={<Matches />} />
              <Route path="matches/:matchKey" element={<MatchScout />} />
              <Route path="picklists" element={<PickLists />} />
              <Route path="picklists/:listId" element={<PickListBoard />} />
            </Route>
          </Routes>
        </Suspense>
      </Authenticated>
    </>
  );
}
