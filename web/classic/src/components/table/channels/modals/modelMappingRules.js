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
 * Model mapping batch helpers.
 *
 * A naming rule is applied to the selected names to derive the other side of
 * the mapping. `strip-*` rules accept several comma-separated affixes and
 * remove the first one that matches. The backend matches mapping keys
 * exactly, so rules are expanded on the client into explicit pairs before
 * saving.
 *
 * `direction === 'upstream'` means the selected names are the upstream model
 * names and the derived names are what users call (aliases).
 * `direction === 'request'` means the selected names are what users call and
 * the derived names are sent upstream.
 */
export function deriveModelMappingPairs(models, direction, rule) {
  const seen = new Set();
  const requestNames = new Set();
  const result = {
    pairs: [],
    unchanged: [],
    conflicts: [],
  };
  const affixes =
    rule && typeof rule.values === 'string'
      ? rule.values
          .split(',')
          .map((value) => value.trim())
          .filter(Boolean)
      : [];
  for (const raw of models || []) {
    const model = String(raw ?? '').trim();
    if (!model || seen.has(model)) continue;
    seen.add(model);
    let derived = model;
    if (rule.type === 'strip-prefix') {
      const prefix = affixes.find((affix) => model.startsWith(affix));
      if (prefix) derived = model.slice(prefix.length);
    } else if (rule.type === 'strip-suffix') {
      const suffix = affixes.find((affix) => model.endsWith(affix));
      if (suffix) derived = model.slice(0, -suffix.length);
    } else if (rule.type === 'add-prefix') {
      derived = `${rule.value ?? ''}${model}`;
    } else if (rule.type === 'add-suffix') {
      derived = `${model}${rule.value ?? ''}`;
    } else if (rule.type === 'replace' && rule.find) {
      derived = model.split(rule.find).join(rule.replaceWith ?? '');
    }
    derived = derived.trim();
    if (!derived || derived === model) {
      result.unchanged.push(model);
      continue;
    }
    const pair =
      direction === 'upstream'
        ? { from: derived, to: model }
        : { from: model, to: derived };
    if (requestNames.has(pair.from)) {
      result.conflicts.push(model);
      continue;
    }
    requestNames.add(pair.from);
    result.pairs.push(pair);
  }
  return result;
}

/**
 * Merges pairs into a model-mapping JSON document. Existing request names keep
 * their position and receive the new upstream name; new pairs are appended.
 * Returns `null` when the current document is not a valid mapping object.
 */
export function mergeModelMappingPairs(current, pairs) {
  const mapping = {};
  const trimmed = typeof current === 'string' ? current.trim() : '';
  if (trimmed) {
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return null;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value !== 'string') return null;
      mapping[key] = value;
    }
  }
  for (const pair of pairs || []) {
    mapping[pair.from] = pair.to;
  }
  if (Object.keys(mapping).length === 0) return '';
  return JSON.stringify(mapping, null, 2);
}
