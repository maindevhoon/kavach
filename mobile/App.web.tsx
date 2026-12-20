import { lazy, Suspense } from "react";

// Keep API-backed builds available for the backend integration checks.
const WebApp = process.env.EXPO_PUBLIC_API_URL
  ? lazy(() => import("./App.tsx"))
  : lazy(() => import("./src/web/Site"));

export default function App() {
  return (
    <Suspense fallback={null}>
      <WebApp />
    </Suspense>
  );
}
