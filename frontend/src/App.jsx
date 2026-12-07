import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AppLayout from "./layouts/AppLayout";
import LandingPage from "./pages/LandingPage";
import DashboardPage from "./pages/DashboardPage";
import ProfilesPage from "./pages/ProfilesPage";
import UploadCvPage from "./pages/UploadCvPage";
import FindFoundersPage from "./pages/FindFoundersPage";
import OutreachPage from "./pages/OutreachPage";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/profiles" element={<ProfilesPage />} />
          <Route path="/profiles/:profileId" element={<ProfilesPage />} />
          <Route path="/upload" element={<UploadCvPage />} />
          <Route path="/match" element={<FindFoundersPage />} />
          <Route path="/outreach" element={<OutreachPage />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
