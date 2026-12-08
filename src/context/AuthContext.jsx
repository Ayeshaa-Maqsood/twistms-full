import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

const AuthContext = createContext(null);

const DEMO_SELLER = {
  id: 'demo-seller-101',
  email: 'seller@twistms.com',
  full_name: 'Marcus Vance',
  role: 'seller',
  phone: '+1 (512) 555-0199',
  agency_name: 'TwistMS Elite Advisory',
  current_plan: 'Free',
  avatar_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=256&q=80',
  created_at: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
};

const DEMO_ADMIN = {
  id: 'admin-101',
  email: 'admin@twistms.com',
  full_name: 'TwistMS Platform Administrator',
  role: 'admin',
  phone: '+1 (512) 555-0100',
  agency_name: 'TwistMS Executive Review Desk',
  current_plan: 'Premium',
  avatar_url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=256&q=80',
  created_at: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(),
};

const LOCAL_USER_KEY = 'twistms_current_user_v2';

// Offline demo mode: only when no Supabase keys are set (local development).
// With a real database, demo accounts and local logins are never used.
export const DEMO_MODE = !isSupabaseConfigured;

const PLAN_CHANGE_DISABLED_MESSAGE =
  'Plan upgrades will be available once online payments are set up. Please contact TwistMS support to change your plan.';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  // Load user profile on startup
  useEffect(() => {
    async function initAuth() {
      if (isSupabaseConfigured) {
        try {
          const { data: { session } } = await supabase.auth.getSession();
          if (session?.user) {
            setUser(session.user);
            await fetchProfile(session.user.id);
          }
        } catch (err) {
          console.warn('Error loading Supabase session:', err);
        }
      } else {
        // Demo mode: restore the demo user saved in this browser, if any
        try {
          const saved = localStorage.getItem(LOCAL_USER_KEY);
          if (saved) {
            const parsed = JSON.parse(saved);
            setUser(parsed);
            setProfile(parsed);
          }
        } catch (e) {
          console.error(e);
        }
      }
      setLoading(false);
    }

    initAuth();

    if (isSupabaseConfigured) {
      // Don't await Supabase calls inside this callback (supabase-js can deadlock);
      // defer the profile fetch instead. When a different user signs in, keep
      // `loading` true until their profile (and role) is known so admin pages
      // don't flash "no access".
      let currentUserId = null;
      const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
        const nextUser = session?.user || null;
        if (!nextUser) {
          currentUserId = null;
          setUser(null);
          setProfile(null);
          setLoading(false);
          return;
        }
        if (nextUser.id === currentUserId) {
          setUser(nextUser); // token refresh etc.
          return;
        }
        currentUserId = nextUser.id;
        setLoading(true);
        setTimeout(async () => {
          await fetchProfile(nextUser.id);
          setUser(nextUser);
          setLoading(false);
        }, 0);
      });

      return () => {
        subscription?.unsubscribe();
      };
    }
  }, []);

  async function fetchProfile(userId) {
    if (!isSupabaseConfigured) return;
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (!error && data) {
        setProfile(data);
      }
    } catch (e) {
      console.warn('Error fetching profile:', e);
    }
  }

  // Sign up new user (Seller or Buyer).
  // The database decides the plan (always Free until payments exist) and only
  // accepts 'seller' or 'buyer' as a role, whatever is sent from here.
  async function signUp({ email, password, fullName, phone, role = 'seller', plan = 'Free' }) {
    if (isSupabaseConfigured) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          // Where the "confirm your email" link sends people back to
          emailRedirectTo: `${window.location.origin}/login?confirmed=1`,
          data: {
            full_name: fullName,
            phone,
            role: role === 'buyer' ? 'buyer' : 'seller',
          },
        },
      });
      if (error) {
        if (error.message && error.message.toLowerCase().includes('rate limit')) {
          // Supabase's built-in mailer allows only a few emails per hour; set up
          // custom SMTP in Supabase (Authentication -> Emails) before launch.
          throw new Error('Too many sign-up attempts right now. Please try again in a few minutes.');
        }
        throw error;
      }
      // With "Confirm email" on, there is no session until the link is clicked
      return { ...data, needsEmailConfirmation: !data.session };
    }

    // Local fallback registration
    const newUser = {
      id: `user-${Date.now()}`,
      email,
      full_name: fullName,
      phone: phone || '',
      role,
      agency_name: role === 'buyer' ? '' : 'Independent Seller',
      current_plan: plan,
      created_at: new Date().toISOString(),
    };
    setUser(newUser);
    setProfile(newUser);
    localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(newUser));
    return { user: newUser };
  }

  // Sign in existing user
  async function signIn({ email, password }) {
    if (isSupabaseConfigured) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
      return data;
    }

    // Local fallback sign in
    const existing = {
      ...DEMO_SELLER,
      email,
      full_name: email.split('@')[0],
    };
    setUser(existing);
    setProfile(existing);
    localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(existing));
    return { user: existing };
  }

  // Email a password-reset link. Always reports success (when the request went
  // through) so the form doesn't reveal which emails have accounts.
  async function requestPasswordReset(email) {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Password reset needs the live database (offline demo mode).' };
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error && !/user not found/i.test(error.message)) {
      return {
        success: false,
        error: /rate limit/i.test(error.message)
          ? 'Too many requests right now. Please try again in a few minutes.'
          : error.message,
      };
    }
    return { success: true };
  }

  // Set a new password for the signed-in user (used by the reset link page)
  async function updatePassword(newPassword) {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Password changes need the live database (offline demo mode).' };
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return { success: false, error: error.message };
    return { success: true };
  }

  // Sign out
  async function signOut() {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setProfile(null);
    localStorage.removeItem(LOCAL_USER_KEY);
  }

  // Plan changes. With a real database, users cannot change their own plan
  // (the database blocks it) until payments are added; admins set plans for now.
  async function selectPlan(newPlan) {
    if (isSupabaseConfigured) {
      if ((profile?.current_plan || 'Free') === newPlan) return { success: true };
      return { success: false, error: PLAN_CHANGE_DISABLED_MESSAGE };
    }

    // Demo mode: local update
    const updated = {
      ...(profile || user || DEMO_SELLER),
      current_plan: newPlan,
      plan_selected_at: new Date().toISOString(),
    };
    setUser(updated);
    setProfile(updated);
    localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(updated));
    return { success: true };
  }

  // Update profile info
  async function updateProfile(updates) {
    if (isSupabaseConfigured) {
      if (!user?.id) return { success: false, error: 'You need to be signed in.' };
      // Role and plan are protected by the database; don't send them.
      const { role: _role, current_plan: _plan, plan_selected_at: _ps, id: _id, email: _email, ...safe } = updates;
      const { error } = await supabase.from('profiles').update(safe).eq('id', user.id);
      if (error) return { success: false, error: error.message };
      setProfile((prev) => ({ ...prev, ...safe }));
      return { success: true };
    }

    const updated = { ...(profile || user), ...updates };
    setUser(updated);
    setProfile(updated);
    localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(updated));
    return { success: true };
  }

  // Demo accounts exist only in offline demo mode.
  function loginAsAdmin() {
    if (!DEMO_MODE) return { success: false, error: 'Demo accounts are disabled.' };
    setUser(DEMO_ADMIN);
    setProfile(DEMO_ADMIN);
    localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(DEMO_ADMIN));
    return { success: true, user: DEMO_ADMIN };
  }

  function loginAsDemoSeller() {
    if (!DEMO_MODE) return { success: false, error: 'Demo accounts are disabled.' };
    setUser(DEMO_SELLER);
    setProfile(DEMO_SELLER);
    localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(DEMO_SELLER));
    return { success: true, user: DEMO_SELLER };
  }

  // Admin comes only from the profile's role, which users cannot change themselves.
  const isAdmin = profile?.role === 'admin';
  const isBuyer = (profile || user)?.role === 'buyer';

  // After a buyer's first listing the database makes them a seller
  // (migration 008); reload the profile so the site shows seller tools.
  async function refreshProfile() {
    if (isSupabaseConfigured) {
      if (user?.id) await fetchProfile(user.id);
      return;
    }
    const current = profile || user;
    if (current?.role === 'buyer') {
      const updated = { ...current, role: 'seller' };
      setUser(updated);
      setProfile(updated);
      localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(updated));
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        profile: profile || user,
        loading,
        currentPlan: profile?.current_plan || user?.current_plan || 'Free',
        isAdmin,
        isBuyer,
        refreshProfile,
        signUp,
        signIn,
        requestPasswordReset,
        updatePassword,
        signOut,
        selectPlan,
        updateProfile,
        loginAsAdmin,
        loginAsDemoSeller,
        isConfigured: isSupabaseConfigured,
        isDemoMode: DEMO_MODE,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
