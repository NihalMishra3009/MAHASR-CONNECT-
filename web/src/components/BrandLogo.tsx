import React from 'react';
import pravahaLogo from '../assets/brand/pravaha-logo.jpg';

interface BrandLogoProps {
  /** Symbol height in CSS px (aligned with Pravaha Design.md 36-48 on web). */
  size?: number;
  /** Render separate bold uppercase PRAVAHA wordmark next to the symbol. */
  showWordmark?: boolean;
  /** Optional compact subtitle line beneath the wordmark. */
  subtitle?: string;
  /** Wordmark font size in CSS px. */
  wordmarkSize?: number;
  /** Forward-leaning italic treatment matching the approved landing header. */
  italicWordmark?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 38,
  showWordmark = true,
  subtitle,
  wordmarkSize = 18,
  italicWordmark = false,
}) => {
  return (
    <div className="pravaha-brand">
      <img
        src={pravahaLogo}
        alt="PRAVAHA"
        className="pravaha-logo-img"
        style={{ height: size }}
      />
      {showWordmark ? (
        <span className="pravaha-brand-text">
          <span
            className={`pravaha-wordmark${italicWordmark ? ' pravaha-wordmark-slanted' : ''}`}
            style={{ fontSize: wordmarkSize }}
          >
            PRAVAHA
          </span>
          {subtitle ? <span className="pravaha-wordmark-sub">{subtitle}</span> : null}
        </span>
      ) : null}
    </div>
  );
};
