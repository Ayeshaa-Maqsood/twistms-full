import React, { useEffect, useState } from 'react';
import { getTestimonials } from '../../lib/directory';

// Show at most this many on the home page (in the admin's chosen order)
const MAX_SHOWN = 3;

function initials(name) {
  return String(name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

export default function TestimonialsSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [reviewsData, setReviews] = useState([]);

  useEffect(() => {
    let alive = true;
    getTestimonials().then((res) => {
      if (alive) setReviews(res.rows.slice(0, MAX_SHOWN));
    });
    return () => {
      alive = false;
    };
  }, []);

  // No published testimonials yet: hide the section rather than show placeholders
  if (reviewsData.length === 0) return null;

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="glass-panel-luxury p-6 sm:p-10 lg:p-12 rounded-3xl border border-[#2B2B2B]/15 bg-white relative overflow-hidden shadow-xl">
        
        {/* Subtle background glow */}
        <div className="absolute right-0 top-0 w-80 h-80 bg-[#B4B4B4]/15 blur-[100px] pointer-events-none" />

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div>
            <div className="text-[#B4B4B4] text-xs font-mono uppercase tracking-widest mb-1.5 font-extrabold">
              Verified Client Records
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#111111] tracking-tight font-editorial">
              Client & Investor Testimonials
            </h2>
            <p className="text-sm text-[#555555] mt-2 font-medium leading-relaxed max-w-2xl">
              Unfiltered feedback from verified buyers, sellers, and licensed brokerage partners across the United States.
            </p>
          </div>

          {/* Dots Indicator Switcher */}
          <div className="flex items-center gap-2">
            {reviewsData.map((_, i) => (
              <button
                key={i}
                onClick={() => setActiveIndex(i)}
                className={`h-2.5 rounded-full transition-all cursor-pointer ${
                  activeIndex === i
                    ? 'w-8 bg-[#2B2B2B]'
                    : 'w-2.5 bg-[#B4B4B4]/30 hover:bg-[#B4B4B4]'
                }`}
                aria-label={`Testimonial ${i + 1}`}
              />
            ))}
          </div>
        </div>

        {/* Highlighted Review Card */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {reviewsData.map((rev, idx) => (
            <div
              key={rev.id}
              onClick={() => setActiveIndex(idx)}
              className={`p-6 rounded-2xl border transition-all duration-300 cursor-pointer flex flex-col justify-between ${
                activeIndex === idx
                  ? 'bg-[#EFEFEF]/50 border-[#B4B4B4] shadow-lg -translate-y-1 ring-1 ring-[#B4B4B4]'
                  : 'bg-white border-[#2B2B2B]/10 hover:border-[#B4B4B4]/50 shadow-sm'
              }`}
            >
              <div>
                {/* 5 Stars */}
                <div className="flex items-center gap-1 text-amber-500 text-sm mb-4">
                  <span aria-label={`${rev.rating} out of 5 stars`}>{'★'.repeat(rev.rating)}</span>
                </div>

                <p className="text-xs sm:text-sm text-[#111111] font-normal leading-relaxed italic">
                  "{rev.quote}"
                </p>
              </div>

              <div className="flex items-center gap-3 pt-6 border-t border-[#2B2B2B]/10 mt-6">
                {rev.photo_url ? (
                  <img
                    src={rev.photo_url}
                    alt={rev.client_name}
                    loading="lazy"
                    className="w-10 h-10 rounded-full object-cover bg-[#EFEFEF] border border-[#B4B4B4]/20 shadow-sm"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-[#1C1C1C] text-white flex items-center justify-center text-xs font-bold" aria-hidden="true">
                    {initials(rev.client_name)}
                  </div>
                )}
                <div>
                  <h4 className="text-sm font-bold text-[#111111] font-editorial">{rev.client_name}</h4>
                  {rev.client_role && <p className="text-[11px] text-[#B4B4B4] font-bold font-mono">{rev.client_role}</p>}
                </div>
              </div>
            </div>
          ))}
        </div>

      </div>
    </section>
  );
}
