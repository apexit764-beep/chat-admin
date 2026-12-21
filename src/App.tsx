import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@components/layout/ProtectedRoute';
import { AdminShell } from '@components/admin/AdminShell';

const Login = lazy(() => import('@pages/Login'));
const AdminDashboard = lazy(() => import('@pages/admin/Dashboard'));
const AdminClients = lazy(() => import('@pages/admin/Clients'));
const AdminPlans = lazy(() => import('@pages/admin/Plans'));
const AdminPlanForm = lazy(() => import('@pages/admin/PlanForm'));
const AdminFinance = lazy(() => import('@pages/admin/Finance'));
const AdminSubscriptions = lazy(() => import('@pages/admin/Subscriptions'));
const AdminReports = lazy(() => import('@pages/admin/Reports'));
const AdminSettings = lazy(() => import('@pages/admin/Settings'));
const AdminActivityLog = lazy(() => import('@pages/admin/ActivityLog'));
const AdminFeedback = lazy(() => import('@pages/admin/Feedback'));
const AdminTeam = lazy(() => import('@pages/admin/Team'));
const AdminClientDetail = lazy(() => import('@pages/admin/ClientDetail'));
const AdminKnowledgeBase = lazy(() => import('@pages/admin/KnowledgeBase'));
const AdminKnowledgeCategories = lazy(() => import('@pages/admin/KnowledgeCategories'));
const AdminProfile = lazy(() => import('@pages/admin/Profile'));
const AdminLiveChat = lazy(() => import('@pages/admin/LiveChat'));
const AdminNotifications = lazy(() => import('@pages/admin/Notifications'));
const AdminIntegrations = lazy(() => import('@pages/admin/Integrations'));
const AdminIndustries = lazy(() => import('@pages/admin/Industries'));
const AdminWidgetSettings = lazy(() => import('@pages/admin/WidgetSettings'));
const AdminPlanRequests = lazy(() => import('@pages/admin/PlanRequests'));
const AIBalanceSettings = lazy(() => import('@pages/admin/AIBalanceSettings'));
const AIBalanceClients = lazy(() => import('@pages/admin/AIBalanceClients'));
const AIBalanceClient = lazy(() => import('@pages/admin/AIBalanceClient'));
const AdminVendors = lazy(() => import('@pages/admin/Vendors'));
const AdminVendorDetail = lazy(() => import('@pages/admin/VendorDetail'));
const AdminVendorPayouts = lazy(() => import('@pages/admin/VendorPayouts'));
const AdminVendorSettings = lazy(() => import('@pages/admin/VendorSettings'));
const AdminReferrals = lazy(() => import('@pages/admin/Referrals'));
const AdminDataSources = lazy(() => import('@pages/admin/DataSources'));
const AdminNumbers = lazy(() => import('@pages/admin/Numbers'));

function PageLoader(): JSX.Element {
  return (
    <div className="flex items-center justify-center h-screen p-12">
      <div className="h-10 w-10 rounded-full border-2 border-primary border-t-transparent animate-spin" />
    </div>
  );
}

export default function App(): JSX.Element {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          element={
            <ProtectedRoute>
              <AdminShell />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<AdminDashboard />} />
          <Route path="/clients" element={<AdminClients />} />
          <Route path="/clients/:id" element={<AdminClientDetail />} />
          <Route path="/plans" element={<AdminPlans />} />
          <Route path="/plans/new" element={<AdminPlanForm />} />
          <Route path="/plans/:id/edit" element={<AdminPlanForm />} />
          <Route path="/finance" element={<AdminFinance />} />
          <Route path="/subscriptions" element={<AdminSubscriptions />} />
          <Route path="/plan-requests" element={<AdminPlanRequests />} />
          <Route path="/reports" element={<AdminReports />} />
          <Route path="/settings" element={<AdminSettings />} />
          <Route path="/activity" element={<AdminActivityLog />} />
          <Route path="/feedback" element={<AdminFeedback />} />
          <Route path="/team" element={<AdminTeam />} />
          <Route path="/knowledge" element={<AdminKnowledgeBase />} />
          <Route path="/knowledge/categories" element={<AdminKnowledgeCategories />} />
          <Route path="/conversations" element={<AdminLiveChat />} />
          <Route path="/notifications" element={<AdminNotifications />} />
          <Route path="/integrations" element={<AdminIntegrations />} />
          <Route path="/industries" element={<AdminIndustries />} />
          <Route path="/widget" element={<AdminWidgetSettings />} />
          <Route path="/vendors" element={<AdminVendors />} />
          <Route path="/vendors/payouts" element={<AdminVendorPayouts />} />
          <Route path="/vendors/settings" element={<AdminVendorSettings />} />
          <Route path="/referrals" element={<AdminReferrals />} />
          <Route path="/data-sources" element={<AdminDataSources />} />
          <Route path="/data-sources/:tab" element={<AdminDataSources />} />
          <Route path="/numbers" element={<AdminNumbers />} />
          <Route path="/numbers/:tab" element={<AdminNumbers />} />
          <Route path="/vendors/:id" element={<AdminVendorDetail />} />
          <Route path="/ai-balance" element={<AIBalanceClients />} />
          <Route path="/ai-balance/settings" element={<AIBalanceSettings />} />
          <Route path="/ai-balance/:id" element={<AIBalanceClient />} />
          <Route path="/profile" element={<AdminProfile />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
