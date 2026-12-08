import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ScrollReveal from '../components/common/ScrollReveal';
import { getAgents, whatsappDigits } from '../lib/directory';
import { US_STATES } from '../config/usStates';
import { whatsappLink } from '../config/brand';

function initials(name) {
  return String(name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

export default function Agents() {
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedState, setSelectedState] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    let alive = true;
    getAgents().then((res) => {
      if (!alive) return;
      setAgents(res.rows);
      setError(res.error || '');
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Only offer states that at least one agent covers
  const coveredStates = Array.from(new Set(agents.flatMap((a) => a.states || []))).sort();

  const q = searchQuery.toLowerCase().trim();
  const filteredAgents = agents.filter((agent) => {
    const matchState = !selectedState || (agent.states || []).includes(selectedState);
    const matchQuery =
      !q ||
      [agent.full_name, agent.agency, agent.license_number].some((v) => String(v || '').toLowerCase().includes(q));
    return matchState && matchQuery;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">

      {/* Page Header */}
      <ScrollReveal direction="down">
        <div className="text-center max-w-3xl mx-auto space-y-2">
          <span className="text-[11px] font-mono uppercase tracking-widest text-[#6E6E6E] font-extrabold">
            Licensed Real Estate Directory
          </span>
          <h1 className="text-4xl sm:text-5xl font-extrabold text-[#111111] font-editorial">
            Verified US Real Estate Agents & Advisors
          </h1>
          <p className="text-sm text-[#2B2B2B] font-medium leading-relaxed">
            Connect directly with state-licensed real estate advisors across all 50 US states. Vetted licensure, verifiable transaction histories, and dedicated buyer & seller representation.
          </p>
        </div>
      </ScrollReveal>

      {loading ? (
        <div className="py-16 text-center text-xs font-mono text-[#666666]">Loading advisors...</div>
      ) : error ? (
        <div role="alert" className="max-w-xl mx-auto p-6 rounded-2xl bg-red-50 border border-red-200 text-center text-xs text-red-800 font-semibold">
          Couldn't load the advisor directory. {error}
        </div>
      ) : agents.length === 0 ? (
        <div className="max-w-xl mx-auto p-10 rounded-3xl bg-white border border-[#2B2B2B]/15 text-center space-y-3 shadow-md">
          <h2 className="text-xl font-bold text-[#111111] font-editorial">Our advisor directory is coming soon</h2>
          <p className="text-xs text-[#555555]">
            We're onboarding licensed agents now. In the meantime, our team can connect you with the right advisor.
          </p>
          <Link to="/contact" className="inline-block btn-luxury px-5 py-2.5 rounded-xl text-xs font-bold">
            Contact TwistMS
          </Link>
        </div>
      ) : (
        <>
          {/* Filter / Search Controls */}
          <ScrollReveal direction="up" delay={100}>
            <div className="glass-panel-luxury p-5 rounded-2xl border border-[#2B2B2B]/15 bg-white max-w-4xl mx-auto flex flex-col sm:flex-row gap-3 items-center shadow-md">
              <div className="flex-1 w-full">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by advisor name, brokerage, or license #..."
                  aria-label="Search advisors"
                  className="w-full bg-[#FFFFFF] text-xs text-[#111111] font-medium border border-[#2B2B2B]/25 rounded-xl px-4 py-3 placeholder:text-[#6B6B6B] focus:outline-none focus:border-[#B4B4B4] shadow-sm"
                />
              </div>
              <div className="w-full sm:w-56">
                <select
                  value={selectedState}
                  onChange={(e) => setSelectedState(e.target.value)}
                  aria-label="Filter by licensed state"
                  className="w-full bg-[#FFFFFF] text-xs text-[#111111] font-semibold border border-[#2B2B2B]/25 rounded-xl px-3.5 py-3 focus:outline-none focus:border-[#B4B4B4] cursor-pointer shadow-sm"
                >
                  <option value="">All Licensed States</option>
                  {coveredStates.map((code) => (
                    <option key={code} value={code}>{US_STATES[code] || code} ({code})</option>
                  ))}
                </select>
              </div>
            </div>
          </ScrollReveal>

          {filteredAgents.length === 0 && (
            <p className="text-center text-sm text-[#555555] font-semibold">No advisors match your search.</p>
          )}

          {/* Agents Grid with Staggered Scroll Reveal */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {filteredAgents.map((agent, idx) => {
              const wa = whatsappDigits(agent.whatsapp || agent.phone);
              const meetingText = `Hi ${agent.full_name}, I am inquiring about your TwistMS advisory services`;
              const meetingHref = wa
                ? `https://wa.me/${wa}?text=${encodeURIComponent(meetingText)}`
                : whatsappLink(`Hi, I'd like to book a meeting with ${agent.full_name}`);
              const hasStats = agent.rating != null || agent.reviews_count != null || agent.closed_count != null;

              return (
                <ScrollReveal key={agent.id} direction="up" delay={(idx % 6) * 100} duration={650}>
                  <div className="glass-panel-luxury glass-card-interactive p-6 rounded-3xl border border-[#2B2B2B]/15 bg-white flex flex-col justify-between space-y-6 shadow-md hover:shadow-xl h-full">
                    {/* Top Identity Header */}
                    <div>
                      <div className="flex items-start gap-4">
                        {agent.photo_url ? (
                          <img
                            src={agent.photo_url}
                            alt={agent.full_name}
                            loading="lazy"
                            className="w-16 h-16 rounded-2xl object-cover bg-[#EFEFEF]/50 shadow-md border border-[#2B2B2B]/15"
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-2xl bg-[#1C1C1C] text-white flex items-center justify-center font-editorial font-bold text-lg shadow-md" aria-hidden="true">
                            {initials(agent.full_name)}
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <h3 className="text-lg font-bold text-[#111111] font-editorial">{agent.full_name}</h3>
                          {agent.agency && <p className="text-xs text-[#6E6E6E] font-bold">{agent.agency}</p>}
                          {agent.license_number && (
                            <span className="text-[10px] font-mono text-[#2B2B2B] block mt-0.5 font-bold">
                              {agent.license_number}
                            </span>
                          )}
                        </div>
                      </div>

                      {agent.bio && (
                        <p className="text-xs text-[#2B2B2B] mt-4 leading-relaxed font-normal line-clamp-3">{agent.bio}</p>
                      )}

                      {/* Service Areas Badge Row */}
                      {(agent.states || []).length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-4">
                          {agent.states.map((st) => (
                            <span
                              key={st}
                              title={US_STATES[st] || st}
                              className="px-2.5 py-0.5 rounded-md text-[10px] font-mono bg-[#EFEFEF]/50 text-[#111111] font-bold border border-[#2B2B2B]/15"
                            >
                              {US_STATES[st] || st}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      {/* Performance stats (only those the admin filled in) */}
                      {hasStats && (
                        <div className="grid grid-cols-3 gap-2 p-3 rounded-2xl bg-[#FAFAFA] border border-[#2B2B2B]/15 text-center mb-4">
                          <div>
                            <span className="block text-sm font-extrabold text-[#111111] font-editorial">
                              {agent.rating != null ? `★ ${Number(agent.rating).toFixed(1)}` : '—'}
                            </span>
                            <span className="text-[9px] text-[#2B2B2B] uppercase font-mono font-bold">Rating</span>
                          </div>
                          <div className="border-x border-[#2B2B2B]/15">
                            <span className="block text-sm font-extrabold text-[#111111] font-editorial">{agent.reviews_count ?? '—'}</span>
                            <span className="text-[9px] text-[#2B2B2B] uppercase font-mono font-bold">Reviews</span>
                          </div>
                          <div>
                            <span className="block text-sm font-extrabold text-[#6E6E6E] font-editorial">{agent.closed_count ?? '—'}</span>
                            <span className="text-[9px] text-[#2B2B2B] uppercase font-mono font-bold">Closed</span>
                          </div>
                        </div>
                      )}

                      {/* Action Buttons */}
                      <div className={`grid gap-2 ${agent.email ? 'grid-cols-2' : 'grid-cols-1'}`}>
                        <a
                          href={meetingHref}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-luxury py-2.5 px-3 rounded-xl text-[11px] font-bold text-center"
                        >
                          Book Meeting
                        </a>
                        {agent.email && (
                          <a
                            href={`mailto:${agent.email}`}
                            className="btn-luxury-outline py-2.5 px-3 rounded-xl text-[11px] font-bold text-center"
                          >
                            Direct Email
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                </ScrollReveal>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
