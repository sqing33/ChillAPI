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

import { useEffect, useState } from 'react';
import { fetchTokenKeys, getServerAddress } from '../../helpers/token';
import { showError } from '../../helpers';

export function useTokenKeys(id, enabled = true) {
  const [keys, setKeys] = useState([]);
  const [serverAddress, setServerAddress] = useState(getServerAddress());
  const [isLoading, setIsLoading] = useState(enabled);

  useEffect(() => {
    let cancelled = false;
    setServerAddress(getServerAddress());
    if (!enabled) {
      setKeys([]);
      setIsLoading(false);
      return () => {
        cancelled = true;
      };
    }

    const loadAllData = async () => {
      setIsLoading(true);
      const fetchedKeys = await fetchTokenKeys();
      if (cancelled) return;
      if (fetchedKeys.length === 0) {
        showError('当前没有可用的启用令牌，请确认是否有令牌处于启用状态！');
      }
      setKeys(fetchedKeys);
      setServerAddress(getServerAddress());
      setIsLoading(false);
    };

    loadAllData();
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return { keys, serverAddress, isLoading };
}
