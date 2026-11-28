import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { IconContext } from "@phosphor-icons/react";
import { MotionConfig } from "motion/react";
import "./index.css";
import Shell from "./components/Shell";
import { TourProvider } from "./components/Tour";
import Home from "./pages/Home";

const Vaults = lazy(() => import("./pages/Vaults"));
const VaultDetail = lazy(() => import("./pages/VaultDetail"));
const Ceremony = lazy(() => import("./pages/Ceremony"));
const Lab = lazy(() => import("./pages/Lab"));
const Tradeoffs = lazy(() => import("./pages/Tradeoffs"));
const Security = lazy(() => import("./pages/Security"));

const page = (el) => (
  <Suspense fallback={<div className="mx-auto h-[60vh] max-w-[1280px] px-4 md:px-8" />}>{el}</Suspense>
);

const router = createBrowserRouter([
  {
    element: <Shell />,
    children: [
      { path: "/", element: <Home /> },
      { path: "/vaults", element: page(<Vaults />) },
      { path: "/vaults/:id", element: page(<VaultDetail />) },
      { path: "/ceremony/:cid", element: page(<Ceremony />) },
      { path: "/lab", element: page(<Lab />) },
      { path: "/tradeoffs", element: page(<Tradeoffs />) },
      { path: "/security", element: page(<Security />) },
      {
        path: "*",
        element: (
          <div className="mx-auto max-w-[1280px] px-4 py-24 md:px-8">
            <h1 className="text-3xl font-semibold tracking-tight">Page not found</h1>
          </div>
        ),
      },
    ],
  },
]);

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <IconContext.Provider value={{ weight: "regular", size: 18 }}>
        <TourProvider>
          <RouterProvider router={router} />
        </TourProvider>
      </IconContext.Provider>
    </MotionConfig>
  </StrictMode>
);
