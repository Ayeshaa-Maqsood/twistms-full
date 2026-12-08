/**
 * Agent directory and client testimonials (tables from migration 007).
 *
 * Live database: read/write Supabase. Anyone sees published rows; admins see
 * everything and can change it (enforced by the database rules).
 * Offline demo mode: the sample people from src/data/* are loaded into this
 * browser's storage so the admin screens can be tried without a database.
 */
import { supabase, isSupabaseConfigured, friendlyDbError, isUuid } from './supabase';
import { agentsData } from '../data/agents';
import { reviewsData } from '../data/reviews';
import { toStateCode } from '../config/usStates';

const TABLES = {
  agents: { localKey: 'twistms_agents_v1', order: [['sort_order', true], ['full_name', true]] },
  testimonials: { localKey: 'twistms_testimonials_v1', order: [['sort_order', true], ['created_at', false]] },
};

// ---- sample data (offline demo mode only) ---------------------------------
function sampleAgents() {
  return agentsData.map((a, i) => ({
    id: a.id,
    full_name: a.name,
    agency: a.agency,
    license_number: a.license,
    states: (a.states || []).map(toStateCode).filter(Boolean),
    phone: a.phone,
    whatsapp: a.phone,
    email: a.email,
    photo_url: a.avatar,
    bio: a.bio,
    rating: a.rating,
    reviews_count: a.reviewsCount,
    closed_count: a.soldCount,
    sort_order: i,
    is_published: true,
    created_at: new Date().toISOString(),
  }));
}

function sampleTestimonials() {
  return reviewsData.map((r, i) => ({
    id: r.id,
    client_name: r.client,
    client_role: r.role,
    quote: r.quote,
    rating: r.rating,
    photo_url: r.avatar,
    review_date: null,
    sort_order: i,
    is_published: true,
    created_at: new Date().toISOString(),
  }));
}

const SAMPLES = { agents: sampleAgents, testimonials: sampleTestimonials };

function loadLocal(table) {
  try {
    const saved = localStorage.getItem(TABLES[table].localKey);
    if (saved) return JSON.parse(saved);
  } catch { /* fall through to samples */ }
  return SAMPLES[table]();
}

function saveLocal(table, rows) {
  try {
    localStorage.setItem(TABLES[table].localKey, JSON.stringify(rows));
  } catch { /* storage full: ignore in demo mode */ }
}

function sortRows(rows, table) {
  const order = TABLES[table].order;
  return [...rows].sort((a, b) => {
    for (const [col, asc] of order) {
      const x = a[col] ?? '';
      const y = b[col] ?? '';
      if (x < y) return asc ? -1 : 1;
      if (x > y) return asc ? 1 : -1;
    }
    return 0;
  });
}

// ---- generic CRUD -----------------------------------------------------------
async function listRows(table, { includeHidden = false } = {}) {
  if (!isSupabaseConfigured) {
    const rows = loadLocal(table).filter((r) => includeHidden || r.is_published);
    return { rows: sortRows(rows, table), error: null };
  }
  let query = supabase.from(table).select('*');
  // Admins can read hidden rows too (database rule); visitors only get published.
  if (!includeHidden) query = query.eq('is_published', true);
  for (const [col, asc] of TABLES[table].order) query = query.order(col, { ascending: asc });
  const { data, error } = await query;
  if (error) return { rows: [], error: friendlyDbError(error) };
  return { rows: data || [], error: null };
}

async function saveRow(table, row) {
  const { id, created_at: _c, updated_at: _u, ...fields } = row;
  if (!isSupabaseConfigured) {
    const rows = loadLocal(table);
    const saved = { ...row, id: id || `${table}-${Date.now()}`, created_at: row.created_at || new Date().toISOString() };
    const idx = rows.findIndex((r) => r.id === saved.id);
    if (idx === -1) rows.push(saved);
    else rows[idx] = saved;
    saveLocal(table, rows);
    return { success: true, row: saved };
  }
  const request = isUuid(id)
    ? supabase.from(table).update(fields).eq('id', id).select().single()
    : supabase.from(table).insert([fields]).select().single();
  const { data, error } = await request;
  if (error) return { success: false, error: friendlyDbError(error) };
  return { success: true, row: data };
}

async function deleteRow(table, id) {
  if (!isSupabaseConfigured) {
    saveLocal(table, loadLocal(table).filter((r) => r.id !== id));
    return { success: true };
  }
  const { data, error } = await supabase.from(table).delete().eq('id', id).select('id, photo_url');
  if (error) return { success: false, error: friendlyDbError(error) };
  if (!data || data.length === 0) return { success: false, error: "It wasn't deleted. You may not have permission." };
  if (data[0].photo_url) {
    import('./media').then((m) => m.removeListingMedia([data[0].photo_url])).catch(() => {});
  }
  return { success: true };
}

// ---- public API -------------------------------------------------------------
export const getAgents = (opts) => listRows('agents', opts);
export const saveAgent = (row) => saveRow('agents', row);
export const deleteAgent = (id) => deleteRow('agents', id);

export const getTestimonials = (opts) => listRows('testimonials', opts);
export const saveTestimonial = (row) => saveRow('testimonials', row);
export const deleteTestimonial = (id) => deleteRow('testimonials', id);

/** Digits for a wa.me link from a phone/WhatsApp number, or '' if unusable. */
export function whatsappDigits(value) {
  const digits = String(value || '').replace(/\D/g, '');
  return digits.length >= 8 ? digits : '';
}
