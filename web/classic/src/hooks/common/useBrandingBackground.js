/*
Copyright (C) 2025 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the License.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program.  If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/

import { useContext, useEffect } from 'react';
import { StatusContext } from '../../context/Status';

// escapeCssUrl keeps a configured URL from breaking out of the url() token it
// is interpolated into, so a value containing a quote or backslash cannot
// inject extra CSS declarations.
const escapeCssUrl = (url) => url.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

/**
 * useBrandingBackground overrides one page background layer with the admin
 * configured image. styleId must be unique per layer; selector is the CSS rule
 * whose ::before background-image is replaced. layers are the gradient/color
 * declarations that must stay on top of the custom image.
 *
 * The injected <style> is removed when the value is empty, so clearing the
 * option restores the bundled default.
 */
export const useBrandingBackground = ({ styleId, selector, statusKey, layers }) => {
  const [statusState] = useContext(StatusContext);
  const raw = statusState?.status?.[statusKey];
  const url = typeof raw === 'string' ? raw.trim() : '';

  useEffect(() => {
    let styleEl = document.getElementById(styleId);
    if (!url) {
      if (styleEl) styleEl.remove();
      return;
    }
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    const layerList = [...layers, `url('${escapeCssUrl(url)}')`].join(',\n    ');
    styleEl.textContent = `${selector} {
  background-image:
    ${layerList};
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
}`;
    return () => {
      const existing = document.getElementById(styleId);
      if (existing && !url) existing.remove();
    };
  }, [styleId, selector, url, layers]);
};

export const CONSOLE_BG_LAYERS = [
  'linear-gradient(90deg, rgba(255,255,255,0.34), rgba(255,255,255,0.16) 22%, rgba(255,255,255,0.08))',
];

export const PRICING_BG_LAYERS = [
  'linear-gradient(90deg, rgba(255,255,255,0.28), rgba(255,255,255,0.12) 24%, rgba(255,255,255,0.06))',
];

export default useBrandingBackground;

export const HOME_SHOWCASE_BG_LAYERS = [
  'linear-gradient(90deg, rgba(255,252,238,0.34), transparent 44%)',
];

/**
 * useBrandingCoverBackground overrides the shared card cover image used by the
 * recharge, invitation, profile and pricing-skeleton cards. Those components do
 * not consume StatusContext, so the value is published as a CSS variable on the
 * document root and the components read it through var(--branding-cover-url).
 */
export const useBrandingCoverBackground = () => {
  const [statusState] = useContext(StatusContext);
  const raw = statusState?.status?.CoverBackgroundURL;
  const url = typeof raw === 'string' ? raw.trim() : '';

  useEffect(() => {
    const root = document.documentElement;
    if (url) {
      root.style.setProperty('--branding-cover-url', `url('${escapeCssUrl(url)}')`);
    } else {
      root.style.removeProperty('--branding-cover-url');
    }
    return () => {
      root.style.removeProperty('--branding-cover-url');
    };
  }, [url]);
};
