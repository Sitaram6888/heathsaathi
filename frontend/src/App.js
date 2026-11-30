import { useEffect } from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Show, SignIn, SignUp } from "@clerk/react";
import { Toaster } from "@/components/ui/sonner";
import ClerkAuthProvider from "@/components/auth/ClerkAuthProvider";
import { AppProvider } from "@/lib/AppContext";
import AppShell from "@/components/hs/AppShell";
import Landing from "@/pages/Landing";
import Dashboard from "@/pages/Dashboard";
import Assistant from "@/pages/Assistant";
import Prescription from "@/pages/Prescription";
import Schemes from "@/pages/Schemes";
import Nearby from "@/pages/Nearby";
import Profile from "@/pages/Profile";
import Reminders from "@/pages/Reminders";
import WhatsApp from "@/pages/WhatsApp";
import Admin from "@/pages/Admin";
import Emergency from "@/pages/Emergency";

const Protected = ({ children }) => (
  <>
    <Show when="signed-in">{children}</Show>
    <Show when="signed-out"><Navigate to="/sign-in" replace /></Show>
  </>
);

const AuthPage = ({ children }) => (
  <div className="hs-ambient min-h-screen flex items-center justify-center px-4 py-10">{children}</div>
);

function App() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return (
    <BrowserRouter>
      <ClerkAuthProvider>
        <AppProvider>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/sign-in/*" element={<AuthPage><SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" withSignUp /></AuthPage>} />
            <Route path="/sign-up/*" element={<AuthPage><SignUp routing="path" path="/sign-up" signInUrl="/sign-in" /></AuthPage>} />
            <Route element={<AppShell />}>
              <Route path="/dashboard" element={<Protected><Dashboard /></Protected>} />
              <Route path="/assistant" element={<Protected><Assistant /></Protected>} />
              <Route path="/prescription" element={<Protected><Prescription /></Protected>} />
              <Route path="/profile" element={<Protected><Profile /></Protected>} />
              <Route path="/reminders" element={<Protected><Reminders /></Protected>} />
              <Route path="/whatsapp" element={<Protected><WhatsApp /></Protected>} />
              <Route path="/admin" element={<Protected><Admin /></Protected>} />
              <Route path="/schemes" element={<Schemes />} />
              <Route path="/nearby" element={<Nearby />} />
              <Route path="/emergency" element={<Emergency />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <Toaster theme="dark" position="top-center" />
        </AppProvider>
      </ClerkAuthProvider>
    </BrowserRouter>
  );
}

export default App;
