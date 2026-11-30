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

import { useRef, useState } from 'react';
import { Button, Form, Typography } from '@douyinfe/semi-ui';
import { useTranslation } from 'react-i18next';
import { API, showError, showSuccess } from '../../helpers';

const { Text } = Typography;

// MaxUploadBytes mirrors service.BrandingMaxUploadBytes; the backend rejects
// anything larger, so refuse early instead of uploading a file that will fail.
const MaxUploadBytes = 10 * 1024 * 1024;

/**
 * BrandingUploader is one branding image field: an upload button that stores
 * the image on the server and writes the returned path into the field, plus a
 * manual URL input kept as an escape hatch for external/CDN images.
 */
const BrandingUploader = ({
  field,
  label,
  placeholder,
  extraText,
  value,
  onChange,
  previewHeight = 64,
}) => {
  const { t } = useTranslation();
  const fileInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    // Reset so selecting the same file twice still fires onChange.
    event.target.value = '';
    if (!file) return;
    if (file.size > MaxUploadBytes) {
      showError(t('图片过大，请选择更小的图片'));
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    setUploading(true);
    try {
      const res = await API.post('/api/option/branding/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const { success, message, data } = res.data;
      if (!success) {
        showError(message || t('上传失败'));
        return;
      }
      // Persist immediately: the option update is what removes the replaced
      // asset, and an uploaded file that is never saved would leak on disk
      // while the site keeps pointing at the old one.
      const saved = await API.put('/api/option/', {
        key: field,
        value: data.path,
      });
      if (!saved.data?.success) {
        showError(saved.data?.message || t('保存失败'));
        return;
      }
      onChange(data.path);
      showSuccess(t('上传成功'));
    } catch (error) {
      showError(t('上传失败'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <Form.Input
        field={field}
        label={label}
        placeholder={placeholder}
        extraText={extraText}
        onChange={onChange}
        showClear
      />
      <div className='mt-2 flex items-center gap-3'>
        <Button
          size='small'
          loading={uploading}
          onClick={() => fileInputRef.current?.click()}
        >
          {t('上传图片')}
        </Button>
        {value ? (
          <img
            src={value}
            alt=''
            style={{
              height: `${previewHeight}px`,
              maxWidth: '240px',
              objectFit: 'contain',
              borderRadius: '4px',
            }}
          />
        ) : (
          <Text type='tertiary' size='small'>
            {t('未设置，使用默认')}
          </Text>
        )}
      </div>
      <input
        ref={fileInputRef}
        type='file'
        accept='image/png,image/jpeg,image/gif,image/webp,image/svg+xml'
        style={{ display: 'none' }}
        onChange={handleFile}
      />
    </div>
  );
};

export default BrandingUploader;
