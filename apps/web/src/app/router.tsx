import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";

import { AppShell } from "./AppShell";
import { RouteFallback } from "./RouteFallback";
import { HomeScreen } from "~/screens/Home/HomeScreen";

// The game and party screens pull in the panorama renderer and the projection
// code, which is most of the bundle. Keeping them lazy means the landing screen
// loads in a fraction of the weight.
const PlayScreen = lazy(() =>
  import("~/screens/Play/PlayScreen").then((m) => ({ default: m.PlayScreen })),
);
const PartyScreen = lazy(() =>
  import("~/screens/Party/PartyScreen").then((m) => ({ default: m.PartyScreen })),
);
const StatsScreen = lazy(() =>
  import("~/screens/Stats/StatsScreen").then((m) => ({ default: m.StatsScreen })),
);
const SetupScreen = lazy(() =>
  import("~/screens/Setup/SetupScreen").then((m) => ({ default: m.SetupScreen })),
);

function deferred(element: React.ReactNode) {
  return <Suspense fallback={<RouteFallback />}>{element}</Suspense>;
}

export const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      { path: "/", element: <HomeScreen /> },
      { path: "/play", element: deferred(<PlayScreen />) },
      { path: "/party", element: deferred(<PartyScreen />) },
      { path: "/party/:code", element: deferred(<PartyScreen />) },
      { path: "/stats", element: deferred(<StatsScreen />) },
      { path: "/setup", element: deferred(<SetupScreen />) },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);
