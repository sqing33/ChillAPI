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
 * 登录密码加密（与后端 common.DecryptPassword 对齐）：
 * - 短密码：直接用 RSA-OAEP(SHA-256) 加密，base64 密文
 * - 超过 RSA 单次上限：v2 混合加密 `v2.<wrapped>.<nonce>.<ciphertext>`
 * 服务端未开启加密开关时调用方保持明文提交。
 */

const arrayBufferToBase64 = (buffer) => {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index]);
  }
  return btoa(binary);
};

const pemToDer = (pem) => {
  const body = pem
    .replace('-----BEGIN PUBLIC KEY-----', '')
    .replace('-----END PUBLIC KEY-----', '')
    .replace(/\s+/g, '');
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes.buffer;
};

export async function encryptPassword(password, publicKeyPem, keyId) {
  const subtle = window.crypto?.subtle;
  if (!subtle) {
    throw new Error('当前环境不支持密码加密（需要 HTTPS 或 localhost）');
  }
  const publicKey = await subtle.importKey(
    'spki',
    pemToDer(publicKeyPem),
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['encrypt'],
  );
  const plaintext = new TextEncoder().encode(password);
  const maxChunk = publicKey.algorithm.modulusLength / 8 - 66;

  if (plaintext.byteLength > maxChunk) {
    const secret = window.crypto.getRandomValues(new Uint8Array(32));
    const nonce = window.crypto.getRandomValues(new Uint8Array(12));
    const aesKey = await subtle.importKey('raw', secret, 'AES-GCM', false, [
      'encrypt',
    ]);
    const [wrappedKey, ciphertext] = await Promise.all([
      subtle.encrypt(
        { name: 'RSA-OAEP', label: new TextEncoder().encode('password-v2') },
        publicKey,
        secret,
      ),
      subtle.encrypt(
        {
          name: 'AES-GCM',
          iv: nonce,
          additionalData: new TextEncoder().encode(`password-v2:${keyId}`),
        },
        aesKey,
        plaintext,
      ),
    ]);
    return {
      ciphertext: [
        'v2',
        arrayBufferToBase64(wrappedKey),
        arrayBufferToBase64(nonce.buffer),
        arrayBufferToBase64(ciphertext),
      ].join('.'),
      keyId,
    };
  }

  const ciphertext = await subtle.encrypt(
    { name: 'RSA-OAEP' },
    publicKey,
    plaintext,
  );
  return { ciphertext: arrayBufferToBase64(ciphertext), keyId };
}

export async function fetchPasswordEncryptionKey(api) {
  const res = await api.get('/api/user/login/encryption-key', {
    skipAuthHeader: true,
    disableDuplicate: true,
  });
  if (!res.data?.success) return { enabled: false };
  return res.data.data || { enabled: false };
}

/**
 * 按服务端开关返回登录/验证请求里的密码字段。
 * 关闭时返回 { password }，开启时返回 { password_encrypted, encryption_key_id }。
 */
export async function buildPasswordFields(api, password) {
  const key = await fetchPasswordEncryptionKey(api);
  if (!key?.enabled) return { password };
  if (!key.public_key || !key.kid) {
    throw new Error('服务端密码加密配置不完整，请联系管理员');
  }
  const encrypted = await encryptPassword(password, key.public_key, key.kid);
  return {
    password_encrypted: encrypted.ciphertext,
    encryption_key_id: encrypted.keyId,
  };
}
