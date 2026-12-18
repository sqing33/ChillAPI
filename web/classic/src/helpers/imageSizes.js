/*
Copyright (C) 2025 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/

/**
 * Aspect-ratio / resolution helpers shared by the image studio and the
 * playground agent. Kept free of UI state so both pages can reuse the exact
 * same size table and ratio rules.
 */

export const RESOLUTIONS = ['auto', 'standard', '2k', '4k'];
export const FIXED_RATIOS = ['1:1', '2:3', '3:2', '3:4', '4:3', '9:16', '16:9'];
export const RATIOS = ['auto', ...FIXED_RATIOS];

export const RESOLUTION_LABELS = {
  auto: '自动',
  standard: '标准',
  '2k': '2K',
  '4k': '4K',
};

export const SIZE_MAP = {
  standard: {
    '1:1': '1024x1024',
    '2:3': '1024x1536',
    '3:2': '1536x1024',
    '3:4': '768x1024',
    '4:3': '1024x768',
    '9:16': '1008x1792',
    '16:9': '1792x1008',
  },
  '2k': {
    '1:1': '2048x2048',
    '2:3': '1344x2016',
    '3:2': '2016x1344',
    '3:4': '1536x2048',
    '4:3': '2048x1536',
    '9:16': '1152x2048',
    '16:9': '2048x1152',
  },
  '4k': {
    '1:1': '2880x2880',
    '2:3': '2336x3504',
    '3:2': '3504x2336',
    '3:4': '2448x3264',
    '4:3': '3264x2448',
    '9:16': '2160x3840',
    '16:9': '3840x2160',
  },
};

export const getImageSize = (ratio, resolution) => {
  if (ratio === 'auto' || resolution === 'auto') return '';
  return SIZE_MAP[resolution]?.[ratio] || '';
};

export const getAvailableRatios = (resolution) =>
  resolution === 'auto' ? RATIOS : FIXED_RATIOS;

export const getRatioPreviewStyle = (ratio) => {
  if (ratio === 'auto') {
    return {
      width: 18,
      height: 18,
    };
  }

  const [width, height] = ratio.split(':').map(Number);
  const maxWidth = 18;
  const maxHeight = 18;
  const scale = Math.min(maxWidth / width, maxHeight / height);
  return {
    width: Math.max(6, width * scale),
    height: Math.max(6, height * scale),
  };
};

export const normalizeRatioForResolution = (ratio, resolution) => {
  const available = getAvailableRatios(resolution);
  return available.includes(ratio) ? ratio : available[0];
};

/** Parses the "1024x1536" size string into numeric dimensions. */
export const parseSizeDimensions = (size) => {
  const [width, height] = String(size || '')
    .split('x')
    .map((value) => Number.parseInt(value, 10));
  if (!Number.isFinite(width) || !Number.isFinite(height)) {
    return null;
  }
  return { width, height };
};
