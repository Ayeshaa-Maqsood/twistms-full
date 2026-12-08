import React from 'react';
import { Navigate, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

/**
 * Protects a page: sends logged-out visitors to /login (and back afterwards),
 * and, with requireAdmin, shows a "no access" message to non-admins.
 * The database rules are the real protection; this keeps the UI honest.
 */
export default function RequireAuth({ children, requireAdmin = false }) {
  const { user, isAdmin, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[#111111] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  if (requireAdmin && !isAdmin) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4">
        <div className="max-w-md text-center space-y-3 bg-white rounded-3xl border border-[#2B2B2B]/15 shadow-xl p-8">
          <h1 className="text-2xl font-extrabold text-[#111111] font-editorial">Admins only</h1>
          <p className="text-xs text-[#555555]">
            Your account doesn't have access to the administration portal. If you think this is a mistake,
            contact the TwistMS team.
          </p>
          <Link to="/" className="inline-block mt-2 btn-luxury px-5 py-2.5 rounded-xl text-xs font-bold">
            Back to home
          </Link>
        </div>
      </div>
    );
  }

  return children;
}
