import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { searchProperties, SEARCH_PAGE_SIZE, SEARCH_SORTS } from '../lib/supabase';
import PropertyCard from '../components/common/PropertyCard';
import InteractiveMapView from '../components/common/InteractiveMapView';
import ScrollReveal from '../components/common/ScrollReveal';
import SplitText from '../components/motion/SplitText';
import { EASE, SPRING_SOFT } from '../lib/motion';

const fieldClass =
  'input-luxury w-full bg-white text-xs text-[#111111] font-semibold border border-[#2B2B2B]/20 rounded-xl px-3 py-2.5 focus:outline-none shadow-sm';

const SEARCH_DEBOUNCE_MS = 300;

export default function Search() {
  const [searchParams, setSearchParams] = useSearchParams();
  const reduce = useReducedMotion();

  // Filters live in the URL (shareable / bookmarkable): ?q=&cat=&st=&type=&sort=
  const urlQuery = searchParams.get('q') || '';
  const category = searchParams.get('cat') || 'All';
  const stateCode = searchParams.get('st') || '';
  const typeFilter = searchParams.get('type') || 'All';
  const sortParam = searchParams.get('sort');
  const sort = SEARCH_SORTS.includes(sortParam) ? sortParam : 'featured';

  const [query, setQuery] = useState(urlQuery); // what's typed in the box
  const lastWrittenQuery = useRef(urlQuery);
  const [viewMode, setViewMode] = useState('grid'); // 'grid' or 'map'

  const [results, setResults] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const requestId = useRef(0);

  const updateParams = (changes) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      Object.entries(changes).forEach(([key, value]) => {
        const isDefault = !value || value === 'All' || (key === 'sort' && value === 'featured');
        if (isDefault) next.delete(key);
        else next.set(key, value);
      });
      return next;
    }, { replace: true });
  };

  // Typing: update the URL (and so the search) after a short pause
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed === urlQuery) return undefined;
    const timer = setTimeout(() => {
      lastWrittenQuery.current = trimmed;
      updateParams({ q: trimmed });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

  // URL changed from outside (e.g. home page search, back button): show it in the box
  useEffect(() => {
    if (urlQuery !== lastWrittenQuery.current) {
      lastWrittenQuery.current = urlQuery;
      setQuery(urlQuery);
    }
  }, [urlQuery]);

  // Run the search whenever the filters in the URL change
  useEffect(() => {
    const id = ++requestId.current;
    setLoading(true);
    setError('');
    searchProperties({ q: urlQuery, category, type: typeFilter, stateCode, sort, page: 0 }).then((res) => {
      if (id !== requestId.current) return; // a newer search started
      setResults(res.items);
      setTotal(res.total);
      setHasMore(res.hasMore);
      setPage(0);
      setError(res.error || '');
      setLoading(false);
    });
  }, [urlQuery, category, typeFilter, stateCode, sort, retryKey]);

  const loadMore = async () => {
    const id = requestId.current;
    setLoadingMore(true);
    const next = page + 1;
    const res = await searchProperties({ q: urlQuery, category, type: typeFilter, stateCode, sort, page: next });
    if (id !== requestId.current) return; // filters changed meanwhile
    setLoadingMore(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setResults((prev) => {
      const seen = new Set(prev.map((p) => String(p.id)));
      return [...prev, ...res.items.filter((p) => !seen.has(String(p.id)))];
    });
    setTotal(res.total);
    setHasMore(res.hasMore);
    setPage(next);
  };

  const clearFilters = () => {
    lastWrittenQuery.current = '';
    setQuery('');
    setSearchParams({}, { replace: true });
  };

  const categories = ['All', 'Residential', 'Land', 'Commercial', 'Rental'];
  const filteredProperties = results;

  const viewModes = [
    { id: 'grid', label: '⊞ Grid View' },
    { id: 'map', label: '📍 Satellite Map' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">

      {/* Header Banner */}
      <div>
        <ScrollReveal direction="down" distance={12} duration={600}>
          <div className="text-[#B4B4B4] text-xs font-mono uppercase tracking-widest mb-1.5 font-bold">USA Nationwide Database</div>
        </ScrollReveal>
        <SplitText
          as="h1"
          text="Browse & Filter Acquisitions"
          className="text-4xl sm:text-5xl font-extrabold text-[#111111] tracking-tight font-editorial"
          delay={0.1}
        />
        <ScrollReveal direction="up" distance={12} delay={250} duration={600}>
          <p className="text-sm text-[#555555] mt-1.5 font-medium">Search verified residential estates, commercial facilities, timberland, and luxury rentals across all 50 states.</p>
        </ScrollReveal>
      </div>

      {/* Control Bar & Filter System */}
      <ScrollReveal direction="up" delay={100}>
        <div className="glass-panel-luxury p-6 rounded-3xl border border-[#2B2B2B]/15 bg-white shadow-md space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">

            {/* Keyword Input */}
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-mono text-[#111111] uppercase tracking-wider mb-1.5 font-bold" htmlFor="search-q">Search City / ZIP / Landmark</label>
              <input
                id="search-q"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. Austin, Aspen, 78701..."
                className={`${fieldClass} font-medium px-3.5 placeholder:text-[#8A8A8A]`}
              />
            </div>

            {/* Category */}
            <div>
              <label className="block text-[11px] font-mono text-[#111111] uppercase tracking-wider mb-1.5 font-bold" htmlFor="search-cat">Category</label>
              <select id="search-cat" value={category} onChange={(e) => updateParams({ cat: e.target.value })} className={`${fieldClass} cursor-pointer`}>
                {categories.map((c) => (
                  <option key={c} value={c} className="bg-white text-[#111111]">{c}</option>
                ))}
              </select>
            </div>

            {/* Type Filter */}
            <div>
              <label className="block text-[11px] font-mono text-[#111111] uppercase tracking-wider mb-1.5 font-bold" htmlFor="search-type">Listing Type</label>
              <select id="search-type" value={typeFilter} onChange={(e) => updateParams({ type: e.target.value })} className={`${fieldClass} cursor-pointer`}>
                <option value="All" className="bg-white text-[#111111]">All (Sale & Rent)</option>
                <option value="Sale" className="bg-white text-[#111111]">For Sale Only</option>
                <option value="Rent" className="bg-white text-[#111111]">For Rent Only</option>
              </select>
            </div>

            {/* State */}
            <div>
              <label className="block text-[11px] font-mono text-[#111111] uppercase tracking-wider mb-1.5 font-bold" htmlFor="search-state">State</label>
              <select id="search-state" value={stateCode} onChange={(e) => updateParams({ st: e.target.value })} className={`${fieldClass} cursor-pointer`}>
                <option value="" className="bg-white text-[#111111]">All 50 US States</option>
                <option value="TX" className="bg-white text-[#111111]">Texas (TX)</option>
                <option value="CO" className="bg-white text-[#111111]">Colorado (CO)</option>
                <option value="FL" className="bg-white text-[#111111]">Florida (FL)</option>
                <option value="CA" className="bg-white text-[#111111]">California (CA)</option>
                <option value="MT" className="bg-white text-[#111111]">Montana (MT)</option>
                <option value="NY" className="bg-white text-[#111111]">New York (NY)</option>
              </select>
            </div>

          </div>

          {/* Count, View Toggle & Sorting Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between pt-3.5 border-t border-[#2B2B2B]/10 text-xs text-[#555555] font-medium gap-3">
            <div className="flex items-center gap-1">
              Showing
              <span className="relative inline-flex min-w-[1.2rem] justify-center">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={total}
                    initial={reduce ? false : { y: 8, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -8, opacity: 0 }}
                    transition={{ duration: 0.22, ease: EASE }}
                    className="text-[#111111] font-extrabold tabular-nums"
                  >
                    {total}
                  </motion.span>
                </AnimatePresence>
              </span>
              curated {total === 1 ? 'property' : 'properties'}
              {loading && (
                <span className="ml-2 inline-flex items-center gap-1.5 text-[10px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Searching...
                </span>
              )}
            </div>

            <div className="flex items-center gap-4">
              {/* View Mode Toggle with sliding indicator */}
              <div className="flex bg-[#EFEFEF]/50 p-1 rounded-xl border border-[#B4B4B4]/20" role="tablist" aria-label="View mode">
                {viewModes.map((vm) => {
                  const active = viewMode === vm.id;
                  return (
                    <button
                      key={vm.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setViewMode(vm.id)}
                      className={`relative px-3 py-1.5 rounded-lg text-xs font-bold transition-colors duration-300 ${
                        active ? 'text-white' : 'text-[#555555] hover:text-[#2B2B2B]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="search-view-pill"
                          className="absolute inset-0 rounded-lg bg-[#2B2B2B] shadow-sm"
                          transition={reduce ? { duration: 0 } : SPRING_SOFT}
                        />
                      )}
                      <span className="relative z-10">{vm.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono font-bold text-[#111111]">Sort:</span>
                <select
                  value={sort}
                  onChange={(e) => updateParams({ sort: e.target.value })}
                  aria-label="Sort properties"
                  className="input-luxury bg-white text-[#111111] font-semibold border border-[#2B2B2B]/20 rounded-lg px-2.5 py-1 text-xs focus:outline-none shadow-sm"
                >
                  <option value="featured">Featured</option>
                  <option value="newest">Newest</option>
                  <option value="price_low">Price: Low to High</option>
                  <option value="price_high">Price: High to Low</option>
                </select>
              </div>
            </div>
          </div>
        </div>
      </ScrollReveal>

      {/* Grid or Map View Container: crossfade between views */}
      <AnimatePresence mode="wait" initial={false}>
        {viewMode === 'map' ? (
          <motion.div
            key="map"
            initial={{ opacity: 0, y: 20, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.5, ease: EASE } }}
            exit={{ opacity: 0, y: 12, transition: { duration: 0.2 } }}
          >
            <InteractiveMapView properties={filteredProperties} />
          </motion.div>
        ) : (
          <div
            key="grid"
            className="relative grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {error ? (
              <div role="alert" className="col-span-full py-16 text-center rounded-3xl border border-red-200 bg-red-50">
                <p className="text-red-800 text-sm font-semibold">Couldn't load properties. {error}</p>
                <button
                  type="button"
                  onClick={() => setRetryKey((k) => k + 1)}
                  className="mt-4 px-5 py-2.5 rounded-xl text-xs font-bold btn-luxury"
                >
                  Try again
                </button>
              </div>
            ) : loading && filteredProperties.length === 0 ? (
              <div className="col-span-full py-20 text-center text-xs font-mono text-[#666666]">Searching properties...</div>
            ) : filteredProperties.length > 0 ? (
              filteredProperties.map((prop, idx) => (
                <ScrollReveal
                  key={prop.id}
                  direction="up"
                  distance={18}
                  duration={450}
                  delay={Math.min((idx % 3) * 50, 100)}
                >
                  <PropertyCard property={prop} />
                </ScrollReveal>
              ))
            ) : (
              <div className="col-span-full py-20 text-center glass-panel-luxury rounded-3xl border border-[#2B2B2B]/15 bg-white">
                <p className="text-[#555555] text-sm font-semibold">No properties match your exact filters.</p>
                <button
                  onClick={clearFilters}
                  className="mt-4 px-5 py-2.5 rounded-xl text-xs font-bold btn-luxury"
                >
                  Clear Filter Query
                </button>
              </div>
            )}
          </div>
        )}
      </AnimatePresence>

      {/* Paging: results load SEARCH_PAGE_SIZE at a time */}
      {!error && hasMore && (
        <div className="text-center">
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
            className="px-6 py-3 rounded-xl text-xs font-bold btn-luxury-outline cursor-pointer"
          >
            {loadingMore
              ? 'Loading...'
              : `Load ${Math.min(SEARCH_PAGE_SIZE, total - filteredProperties.length)} more of ${total - filteredProperties.length} remaining`}
          </button>
        </div>
      )}

    </div>
  );
}
