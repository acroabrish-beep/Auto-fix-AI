import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { Hero } from './sections/Hero';
import { Trust } from './sections/Trust';
import { Solutions } from './sections/Solutions';
import { Modules } from './sections/Modules';
import { WhoWeServe } from './sections/WhoWeServe';
import { HowItWorks } from './sections/HowItWorks';
import { TVET } from './sections/TVET';
import { DiagnosticPreview } from './sections/DiagnosticPreview';
import { Impact } from './sections/Impact';
import { CTA } from './sections/CTA';

import { ProtectedRoute } from './components/auth/ProtectedRoute';

// Route-level code splitting keeps the landing page payload small; each page is
// fetched only when its route is visited.
const Login = React.lazy(() => import('./pages/auth/Login').then((m) => ({ default: m.Login })));
const Register = React.lazy(() => import('./pages/auth/Register').then((m) => ({ default: m.Register })));
const ForgotPassword = React.lazy(() =>
  import('./pages/auth/ForgotPassword').then((m) => ({ default: m.ForgotPassword })),
);
const Dashboard = React.lazy(() =>
  import('./pages/Dashboard').then((m) => ({ default: m.Dashboard })),
);
const Learning = React.lazy(() =>
  import('./pages/Learning').then((m) => ({ default: m.Learning })),
);
const LearningModule = React.lazy(() =>
  import('./pages/LearningModule').then((m) => ({ default: m.LearningModule })),
);
const VirtualLab = React.lazy(() =>
  import('./pages/VirtualLab').then((m) => ({ default: m.VirtualLab })),
);
const LabEngine = React.lazy(() =>
  import('./pages/LabEngine').then((m) => ({ default: m.LabEngine })),
);
const Diagnostics = React.lazy(() =>
  import('./pages/Diagnostics').then((m) => ({ default: m.Diagnostics })),
);
const DiagnosticHistory = React.lazy(() =>
  import('./pages/DiagnosticHistory').then((m) => ({ default: m.DiagnosticHistory })),
);
const Vehicles = React.lazy(() =>
  import('./pages/Vehicles').then((m) => ({ default: m.Vehicles })),
);
const VehicleDetails = React.lazy(() =>
  import('./pages/VehicleDetails').then((m) => ({ default: m.VehicleDetails })),
);
const AddVehicle = React.lazy(() =>
  import('./pages/vehicles/AddVehicle').then((m) => ({ default: m.AddVehicle })),
);
const Settings = React.lazy(() =>
  import('./pages/Settings').then((m) => ({ default: m.Settings })),
);
const Repairs = React.lazy(() =>
  import('./pages/Repairs').then((m) => ({ default: m.Repairs })),
);
const RepairDetail = React.lazy(() =>
  import('./pages/RepairDetail').then((m) => ({ default: m.RepairDetail })),
);
const Search = React.lazy(() => import('./pages/Search').then((m) => ({ default: m.Search })));
const GlobalDashboard = React.lazy(() =>
  import('./pages/admin/GlobalDashboard').then((m) => ({ default: m.GlobalDashboard })),
);
const SchoolDashboard = React.lazy(() =>
  import('./pages/school-admin/SchoolDashboard').then((m) => ({ default: m.SchoolDashboard })),
);
const DepartmentAdminDashboard = React.lazy(() =>
  import('./pages/department-admin/DepartmentAdminDashboard').then((m) => ({
    default: m.DepartmentAdminDashboard,
  })),
);
const InstructorDashboard = React.lazy(() =>
  import('./pages/instructor/InstructorDashboard').then((m) => ({
    default: m.InstructorDashboard,
  })),
);
const StudentDashboard = React.lazy(() =>
  import('./pages/student/StudentDashboard').then((m) => ({ default: m.StudentDashboard })),
);
const GarageDashboard = React.lazy(() =>
  import('./pages/garage-admin/GarageDashboard').then((m) => ({ default: m.GarageDashboard })),
);
const MechanicDashboard = React.lazy(() =>
  import('./pages/mechanic/MechanicDashboard').then((m) => ({ default: m.MechanicDashboard })),
);

const WorkshopPage = React.lazy(() => import('./workshop/WorkshopPage'));
const WorkshopSelectorPage = React.lazy(() => import('./workshop/WorkshopSelectorPage'));
const CorollaWorkshopPage = React.lazy(() => import('./workshop/corolla/CorollaWorkshopPage'));
const CampusDashboard = React.lazy(() => import('./pages/campus/CampusDashboard'));
const CampusTutor = React.lazy(() => import('./pages/campus/CampusTutor'));
const Corolla2004Diagnostics = React.lazy(() => import('./pages/diagnostics/Corolla2004Diagnostics'));
const ElectricalTwinPage = React.lazy(() => import('./pages/ElectricalTwinPage'));
const CampusWorkshop = React.lazy(() => import('./pages/campus/CampusWorkshop'));

function RouteFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#070c14] text-sm text-slate-300">
      Loading AutoFix AI…
    </div>
  );
}

function CampusRoute({ children }: { children: React.ReactNode }) {
  return <React.Suspense fallback={<RouteFallback />}>{children}</React.Suspense>;
}

const LandingPage = () => {
  const { t } = useTranslation();

  return (
  <div className="min-h-screen bg-white">
    <Navbar />
    <main>
      <Hero />
      <Trust />
      <Solutions />
      <Modules />
      <WhoWeServe />
      <HowItWorks />
      <TVET />
      <DiagnosticPreview />

      {/* Future Platform Preview */}
      <section className="py-24 bg-white border-t">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
           <div className="text-center mb-16">
              <h2 className="text-3xl font-bold text-brand-navy mb-4">{t('extras.coming_title')}</h2>
              <p className="text-slate-600">{t('extras.coming_subtitle')}</p>
           </div>
           <div className="grid grid-cols-2 md:grid-cols-4 gap-8 opacity-60 grayscale hover:grayscale-0 transition-all">
              <div className="text-center p-6 border rounded-2xl">
                  <div className="font-bold text-slate-900 mb-1">{t('extras.coming_obd_title')}</div>
                  <div className="text-xs text-slate-500 uppercase tracking-tighter">{t('extras.coming_obd_desc')}</div>
              </div>
              <div className="text-center p-6 border rounded-2xl">
                  <div className="font-bold text-slate-900 mb-1">{t('extras.coming_virtual_title')}</div>
                  <div className="text-xs text-slate-500 uppercase tracking-tighter">{t('extras.coming_virtual_desc')}</div>
              </div>
              <div className="text-center p-6 border rounded-2xl">
                  <div className="font-bold text-slate-900 mb-1">{t('extras.coming_marketplace_title')}</div>
                  <div className="text-xs text-slate-500 uppercase tracking-tighter">{t('extras.coming_marketplace_desc')}</div>
              </div>
              <div className="text-center p-6 border rounded-2xl">
                  <div className="font-bold text-slate-900 mb-1">{t('extras.coming_certs_title')}</div>
                  <div className="text-xs text-slate-500 uppercase tracking-tighter">{t('extras.coming_certs_desc')}</div>
              </div>
           </div>
        </div>
      </section>

      <Impact />
      <CTA />
    </main>
    <Footer />
  </div>
  );
};

function App() {
  return (
    <Router>
      <React.Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />

        {/* AutoFix Campus LMS — public demo role switcher, no Appwrite login required */}
        <Route path="/campus" element={<CampusRoute><CampusDashboard /></CampusRoute>} />
        <Route path="/campus/workshop" element={<CampusRoute><CampusWorkshop /></CampusRoute>} />
        <Route path="/campus/workshop/:taskId" element={<CampusRoute><CampusWorkshop /></CampusRoute>} />
        <Route path="/campus/tutor" element={<CampusRoute><CampusTutor /></CampusRoute>} />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/learning"
          element={
            <ProtectedRoute>
              <Learning />
            </ProtectedRoute>
          }
        />

        <Route
          path="/learning/:moduleId"
          element={
            <ProtectedRoute>
              <LearningModule />
            </ProtectedRoute>
          }
        />

        <Route
          path="/lab/engine-basics"
          element={
            <ProtectedRoute>
              <LabEngine />
            </ProtectedRoute>
          }
        />

        <Route
          path="/workshop"
          element={
            <ProtectedRoute>
              <React.Suspense
                fallback={
                  <div className="flex min-h-screen items-center justify-center bg-[#070d14] text-sm text-slate-300">
                    Loading 3D workshop…
                  </div>
                }
              >
                <WorkshopPage />
              </React.Suspense>
            </ProtectedRoute>
          }
        />

        <Route
          path="/workshops"
          element={
            <ProtectedRoute>
              <React.Suspense
                fallback={
                  <div className="flex min-h-screen items-center justify-center bg-[#070d14] text-sm text-slate-300">
                    Loading vehicle selector…
                  </div>
                }
              >
                <WorkshopSelectorPage />
              </React.Suspense>
            </ProtectedRoute>
          }
        />

        <Route
          path="/workshop/corolla-2004"
          element={
            <ProtectedRoute>
              <React.Suspense
                fallback={
                  <div className="flex min-h-screen items-center justify-center bg-[#070d14] text-sm text-slate-300">
                    Loading Corolla 3D workshop…
                  </div>
                }
              >
                <CorollaWorkshopPage />
              </React.Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/workshop/corolla-2004/diagnostics"
          element={
            <ProtectedRoute>
              <React.Suspense
                fallback={
                  <div className="flex min-h-screen items-center justify-center bg-[#070d14] text-sm text-slate-300">
                    Loading Corolla Diagnostic Workbench
                  </div>
                }
              >
                <Corolla2004Diagnostics />
              </React.Suspense>
            </ProtectedRoute>
          }
        />
        <Route path="/workshop/corolla" element={<Navigate to="/workshop/corolla-2004" replace />} />

        <Route
          path="/electrical-twin"
          element={
            <ProtectedRoute>
              <React.Suspense
                fallback={
                  <div className="flex min-h-screen items-center justify-center bg-[#060b13] text-sm text-slate-300">
                    Loading shared electrical twin…
                  </div>
                }
              >
                <ElectricalTwinPage />
              </React.Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/workshop/electrical-twin"
          element={<Navigate to="/electrical-twin" replace />}
        />

        <Route
          path="/lab/:moduleId"
          element={
            <ProtectedRoute>
              <VirtualLab />
            </ProtectedRoute>
          }
        />
        <Route
          path="/lab/legacy/:moduleId"
          element={
            <ProtectedRoute>
              <VirtualLab />
            </ProtectedRoute>
          }
        />

        <Route
          path="/diagnostics"
          element={
            <ProtectedRoute>
              <Diagnostics />
            </ProtectedRoute>
          }
        />

        <Route
          path="/diagnostics/history"
          element={
            <ProtectedRoute>
              <DiagnosticHistory />
            </ProtectedRoute>
          }
        />

        <Route
          path="/vehicles"
          element={
            <ProtectedRoute>
              <Vehicles />
            </ProtectedRoute>
          }
        />

        <Route
          path="/vehicles/add"
          element={
            <ProtectedRoute>
              <AddVehicle />
            </ProtectedRoute>
          }
        />

        <Route
          path="/vehicles/:vehicleId"
          element={
            <ProtectedRoute>
              <VehicleDetails />
            </ProtectedRoute>
          }
        />

        <Route
          path="/settings"
          element={
            <ProtectedRoute>
              <Settings />
            </ProtectedRoute>
          }
        />

        <Route
          path="/repairs"
          element={
            <ProtectedRoute>
              <Repairs />
            </ProtectedRoute>
          }
        />

        <Route
          path="/repairs/:guideId"
          element={
            <ProtectedRoute>
              <RepairDetail />
            </ProtectedRoute>
          }
        />

        <Route
          path="/search"
          element={
            <ProtectedRoute>
              <Search />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/*"
          element={
            <ProtectedRoute allowedRoles={['global_admin']}>
              <GlobalDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/school-admin/*"
          element={
            <ProtectedRoute allowedRoles={['tvet_admin']}>
              <SchoolDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/department-admin/*"
          element={
            <ProtectedRoute allowedRoles={['department_admin']}>
              <DepartmentAdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/instructor/*"
          element={
            <ProtectedRoute allowedRoles={['instructor']}>
              <InstructorDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/student/*"
          element={
            <ProtectedRoute allowedRoles={['student']}>
              <StudentDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/garage-admin/*"
          element={
            <ProtectedRoute allowedRoles={['garage_admin']}>
              <GarageDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/mechanic/*"
          element={
            <ProtectedRoute allowedRoles={['mechanic']}>
              <MechanicDashboard />
            </ProtectedRoute>
          }
        />

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </React.Suspense>
    </Router>
  );
}

export default App;


