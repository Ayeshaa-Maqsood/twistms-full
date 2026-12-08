import React, { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { supabase, isSupabaseConfigured, isUuid, normalizeProperty } from '../lib/supabase';

const FavoritesContext = createContext();
const LOCAL_KEY = 'twistms_favorites';

function loadGuestFavorites() {
  try {
    const saved = localStorage.getItem(LOCAL_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
}

function saveGuestFavorites(list) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
  } catch (err) {
    console.error('Failed to save favorites', err);
  }
}

/**
 * Saved properties.
 * - Visitors (and offline demo mode): kept in this browser.
 * - Signed-in users with a live database: kept in the `favorites` table
 *   (migration 004), so they follow the user to any device. Anything saved
 *   before signing in is added to the account once, then cleared locally.
 */
export function FavoritesProvider({ children }) {
  const { user } = useAuth();
  const accountId = isSupabaseConfigured && isUuid(user?.id) ? user.id : null;

  const [favorites, setFavorites] = useState(loadGuestFavorites);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // Switch between the guest list and the account list when the user changes
  useEffect(() => {
    let cancelled = false;

    if (!accountId) {
      setFavorites(loadGuestFavorites());
      return undefined;
    }

    async function loadAccountFavorites() {
      // 1. Move guest favorites (real listings only) into the account
      const guest = loadGuestFavorites().filter((p) => isUuid(String(p.id)));
      if (guest.length > 0) {
        const { error } = await supabase
          .from('favorites')
          .upsert(
            guest.map((p) => ({ user_id: accountId, property_id: p.id })),
            { onConflict: 'user_id,property_id', ignoreDuplicates: true }
          );
        if (!error) saveGuestFavorites([]);
        else console.warn('Could not merge saved properties into account:', error.message);
      }

      // 2. Load the account's favorites with their listing details.
      //    Listings the user can no longer see (expired, removed) come back null.
      const { data, error } = await supabase
        .from('favorites')
        .select('property_id, created_at, properties(*)')
        .eq('user_id', accountId)
        .order('created_at', { ascending: false });

      if (cancelled) return;
      if (error) {
        console.warn('Could not load saved properties:', error.message);
        return;
      }
      setFavorites((data || []).filter((row) => row.properties).map((row) => normalizeProperty(row.properties)));
    }

    loadAccountFavorites();
    return () => {
      cancelled = true;
    };
  }, [accountId]);

  // Guests: persist to this browser
  useEffect(() => {
    if (!accountId) saveGuestFavorites(favorites);
  }, [favorites, accountId]);

  const toggleFavorite = (property) => {
    const exists = favorites.some((p) => String(p.id) === String(property.id));
    setFavorites((prev) =>
      exists ? prev.filter((p) => String(p.id) !== String(property.id)) : [property, ...prev]
    );

    if (!accountId) return;

    if (!isUuid(String(property.id))) {
      // Sample listings can't be saved to an account; keep them in this session only
      return;
    }

    const request = exists
      ? supabase.from('favorites').delete().eq('user_id', accountId).eq('property_id', property.id)
      : supabase.from('favorites').insert([{ user_id: accountId, property_id: property.id }]);

    request.then(({ error }) => {
      if (!error) return;
      console.warn('Saving favorite failed:', error.message);
      // Undo the optimistic change
      setFavorites((prev) =>
        exists ? [property, ...prev] : prev.filter((p) => String(p.id) !== String(property.id))
      );
    });
  };

  const isFavorite = (propertyId) => favorites.some((p) => String(p.id) === String(propertyId));

  const clearFavorites = () => {
    setFavorites([]);
    if (accountId) {
      supabase
        .from('favorites')
        .delete()
        .eq('user_id', accountId)
        .then(({ error }) => {
          if (error) console.warn('Clearing favorites failed:', error.message);
        });
    }
  };

  return (
    <FavoritesContext.Provider
      value={{
        favorites,
        toggleFavorite,
        isFavorite,
        isDrawerOpen,
        setIsDrawerOpen,
        clearFavorites,
      }}
    >
      {children}
    </FavoritesContext.Provider>
  );
}

export function useFavorites() {
  const context = useContext(FavoritesContext);
  if (!context) {
    throw new Error('useFavorites must be used within a FavoritesProvider');
  }
  return context;
}
