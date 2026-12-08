import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { FavoritesProvider } from './context/FavoritesContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import Header from './components/common/Header';
import Footer from './components/common/Footer';
import AIAssistantWidget from './components/common/AIAssistantWidget';
import FavoritesDrawer from './components/common/FavoritesDrawer';
import ScrollProgressBar from './components/common/ScrollProgressBar';
import SparkleField from './components/common/SparkleField';
import RequireAuth from './components/common/RequireAuth';
import IntroCurtain from './components/motion/IntroCurtain';
import PageTransition from './components/motion/PageTransition';
import Home from './pages/Home';
import Search from './pages/Search';
import Agents from './pages/Agents';
import Contact from './pages/Contact';
import Pricing from './pages/Pricing';
import PropertyDetail from './pages/PropertyDetail';
import SubmitProperty from './pages/SubmitProperty';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import SellerDashboard from './pages/SellerDashboard';
import AdminDashboard from './pages/AdminDashboard';
import Account from './pages/Account';

// Buyers have no listings yet, so "/dashboard" takes them to their account page
function DashboardRoute() {
  const { isBuyer } = useAuth();
  return isBuyer ? <Navigate to="/account" replace /> : <SellerDashboard />;
}

function App() {
  return (
    // reducedMotion="user": Framer Motion drops transform/layout animation
    // (keeps opacity) whenever the OS requests reduced motion.
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <FavoritesProvider>
          <Router>
            <div className="min-h-screen text-[#111111] flex flex-col site-gradient-bg relative selection:bg-[#B4B4B4]/20 selection:text-[#111111]">
              <div aria-hidden="true" className="site-glass" />
              <SparkleField />
              <IntroCurtain />
              <ScrollProgressBar />
              <Header />
              <main className="flex-1">
                <PageTransition>
                  <Routes>
                    <Route path="/" element={<Home />} />
                    <Route path="/search" element={<Search />} />
                    <Route path="/agents" element={<Agents />} />
                    <Route path="/pricing" element={<Pricing />} />
                    <Route path="/contact" element={<Contact />} />
                    <Route path="/submit" element={<RequireAuth><SubmitProperty /></RequireAuth>} />
                    <Route path="/property/:id" element={<PropertyDetail />} />
                    <Route path="/login" element={<Login />} />
                    <Route path="/register" element={<Register />} />
                    <Route path="/forgot-password" element={<ForgotPassword />} />
                    <Route path="/reset-password" element={<ResetPassword />} />
                    <Route path="/dashboard" element={<RequireAuth><DashboardRoute /></RequireAuth>} />
                    <Route path="/account" element={<RequireAuth><Account /></RequireAuth>} />
                    <Route path="/admin" element={<RequireAuth requireAdmin><AdminDashboard /></RequireAuth>} />
                  </Routes>
                </PageTransition>
              </main>

              {/* 24/7 AI Real Estate Assistant Floating Hub */}
              <AIAssistantWidget />

              {/* Saved Properties Slide-out Drawer */}
              <FavoritesDrawer />

              <Footer />
            </div>
          </Router>
        </FavoritesProvider>
      </AuthProvider>
    </MotionConfig>
  );
}

export default App;
