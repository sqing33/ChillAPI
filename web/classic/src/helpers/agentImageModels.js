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

import { API } from './api';
import { AGENT_TOOL_LIMITS } from './agentTools';

const IMAGE_MODELS_ENDPOINT = '/api/user/image-models';

/**
 * Lists the image models this deployment can actually serve to the signed-in
 * user. The backend resolves capability from the serving channels plus the
 * administrator's 清荫 image settings, so no model name is hardcoded here.
 */
export const loadPlatformImageModels = async () => {
  const res = await API.get(IMAGE_MODELS_ENDPOINT);
  const data = Array.isArray(res.data?.data) ? res.data.data : [];
  return data
    .map((item) => ({
      model: String(item?.model || '').trim(),
      modes: Array.isArray(item?.modes) ? item.modes : [],
      maxN: Number(item?.max_n) || 0,
      singleEndpoint: item?.single_endpoint === true,
    }))
    .filter((item) => item.model);
};

export const buildImageModelOptions = (imageModels = []) =>
  imageModels.map((item) => ({ label: item.model, value: item.model }));

/**
 * Per-request ceiling for one image model: the configured max_n when the
 * administrator set one, otherwise the agent's own hard cap.
 */
export const resolveImageModelMaxCount = (imageModels = [], model) => {
  const entry = imageModels.find((item) => item.model === model);
  const configured = Number(entry?.maxN) || 0;
  if (configured > 0) {
    return Math.min(configured, AGENT_TOOL_LIMITS.maxCountPerCall);
  }
  return AGENT_TOOL_LIMITS.maxCountPerCall;
};
