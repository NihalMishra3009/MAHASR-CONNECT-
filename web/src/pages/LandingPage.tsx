import { ArrowRight, QrCode, Radio, ShieldCheck, Split } from 'lucide-react';
import React from 'react';
import { useNavigate } from 'react-router-dom';
import isometricHero from '../assets/brand/pravaha-isometric-hero.png';
import { BrandLogo } from '../components/BrandLogo';

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="landing-shell" id="top">
      <header className="landing-header">
        <div className="landing-header-inner">
          <BrandLogo size={40} wordmarkSize={22} italicWordmark />

          <nav className="landing-nav-links" aria-label="Landing Navigation">
            <a href="#top" className="landing-nav-link active">
              Home
            </a>
            <a href="#overview" className="landing-nav-link">
              Platform
            </a>
            <a href="#corridor" className="landing-nav-link">
              About
            </a>
            <a href="#contact" className="landing-nav-link">
              Contact
            </a>
          </nav>

          <div className="landing-header-actions">
            <button
              type="button"
              className="btn btn-primary btn-pill landing-cta-pill"
              onClick={() => navigate('/login')}
            >
              <span>Get Started</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </header>

      <main>
        <section className="landing-hero-wrapper" aria-label="PRAVAHA Hero">
          {/* Ambient PRAVAHA gradient blobs (mint, cyan, blue, purple, subtle peach) */}
          <div className="landing-ambient-layer" aria-hidden="true">
            <div className="ambient-blob ambient-blob-mint" />
            <div className="ambient-blob ambient-blob-purple" />
            <div className="ambient-blob ambient-blob-peach" />
            <div className="ambient-blob ambient-blob-left" />
          </div>

          <div className="landing-hero-inner landing-hero-grid">
            <div className="landing-hero-copy">
              <h1 className="landing-hero-title">PRAVAHA</h1>
              <h2 className="landing-hero-lead">
                A seamless high-speed rail experience.
              </h2>
              <p className="landing-hero-desc">
                A connected digital platform for passengers and rail operations.
              </p>

              <div className="landing-cta-row">
                <button
                  type="button"
                  className="btn btn-primary btn-pill landing-hero-btn-primary"
                  onClick={() => navigate('/login')}
                >
                  <span>Operations Portal</span>
                  <ArrowRight size={16} />
                </button>
                <a href="#overview" className="btn btn-pill landing-hero-btn-outline">
                  Explore Platform
                </a>
              </div>

              <div className="landing-tag-row">
                <span className="landing-tag-accent" />
                <span>Passenger App • Operations Portal</span>
              </div>
            </div>

            <div className="landing-artwork-stage">
              <img
                src={isometricHero}
                alt="PRAVAHA 2.5D isometric high-speed bullet train and station platform"
                className="landing-isometric-artwork"
              />
            </div>
          </div>
        </section>

        <section id="overview" className="landing-overview-band">
          <div className="landing-overview-ambient" aria-hidden="true">
            <div className="ambient-blob ambient-blob-band-cyan" />
            <div className="ambient-blob ambient-blob-band-lavender" />
          </div>
          <div className="landing-overview-inner">
            <div style={{ marginBottom: 28 }}>
              <span className="corridor-eyebrow">
                <span className="corridor-eyebrow-bar" />
                Mumbai–Ahmedabad High-Speed Rail
              </span>
              <h2 style={{ fontSize: 28, fontWeight: 800, marginTop: 10 }}>
                Unified Corridor Control & Gate Operations
              </h2>
              <p style={{ fontSize: 15, color: 'var(--text-secondary)', marginTop: 6, maxWidth: 640 }}>
                Real-time synchronization across the 12-station, 508.2 km corridor connecting passenger tickets, station gates, and operations control.
              </p>
            </div>

            <div id="corridor" className="landing-capabilities-grid">
              <div className="landing-capability-cell">
                <Split size={20} color="var(--primary)" />
                <h3 style={{ fontSize: 15.5, fontWeight: 700 }}>Station & Platforms</h3>
                <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                  Platform assignment with headway conflict checks and live boarding gate propagation across 12 corridor stations.
                </p>
              </div>

              <div className="landing-capability-cell">
                <QrCode size={20} color="var(--primary)" />
                <h3 style={{ fontSize: 15.5, fontWeight: 700 }}>Gate & QR Scanner</h3>
                <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                  Camera-based and manual cryptographic QR pass validation triggering real-time passenger boarding confirmation.
                </p>
              </div>

              <div className="landing-capability-cell">
                <Radio size={20} color="var(--primary)" />
                <h3 style={{ fontSize: 15.5, fontWeight: 700 }}>Live Operations</h3>
                <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                  Centralized fleet monitoring, boarding progress tracking, targeted alerts, and WebSocket event streams.
                </p>
              </div>

              <div className="landing-capability-cell">
                <ShieldCheck size={20} color="var(--primary)" />
                <h3 style={{ fontSize: 15.5, fontWeight: 700 }}>Simulation Centre</h3>
                <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                  Dedicated administrator workspace to run timetables, accelerate corridor clocks, and test disruption scenarios.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer id="contact" className="landing-footer">
        <div className="landing-footer-inner">
          <BrandLogo size={28} wordmarkSize={15} />
          <span>Mumbai–Ahmedabad High-Speed Rail Operations Portal</span>
        </div>
      </footer>
    </div>
  );
};
