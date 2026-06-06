import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuthStore } from './store/auth.store'
import Layout from './components/layout/Layout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Sessions from './pages/Sessions'
import ApiTester from './pages/ApiTester'
import Templates from './pages/Templates'
import AutoReply from './pages/AutoReply'
import Webhooks from './pages/Webhooks'
import MessageQueue from './pages/MessageQueue'
import MetabaseBlast from './pages/MetabaseBlast'
import Groups from './pages/Groups'
import ApiDocs from './pages/ApiDocs'
import AuditLogs from './pages/AuditLogs'
import UserApprovals from './pages/UserApprovals'
import Inbox from './pages/Inbox'
import FlowBuilder from './pages/FlowBuilder'

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuthStore()
  return user ? <>{children}</> : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
          <Route index element={<Dashboard />} />
          <Route path="inbox" element={<Inbox />} />
          <Route path="sessions" element={<Sessions />} />
          <Route path="api-tester" element={<ApiTester />} />
          <Route path="templates" element={<Templates />} />
          <Route path="auto-reply" element={<AutoReply />} />
          <Route path="webhooks" element={<Webhooks />} />
          <Route path="queue" element={<MessageQueue />} />
          <Route path="metabase-blast" element={<MetabaseBlast />} />
          <Route path="groups" element={<Groups />} />
          <Route path="api-docs" element={<ApiDocs />} />
          <Route path="audit-logs" element={<AuditLogs />} />
          <Route path="user-approvals" element={<UserApprovals />} />
          <Route path="flow-builder" element={<FlowBuilder />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
