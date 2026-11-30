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

package service

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
)

const (
	// BrandingUploadDir is the on-disk directory holding site branding assets
	// (logo and page backgrounds). It lives under the persistent data volume so
	// replacing the container does not lose uploaded images.
	BrandingUploadDir = "/data/uploads/branding"
	// BrandingURLPrefix is the public URL prefix the uploaded assets are served
	// from; stored option values hold paths starting with it.
	BrandingURLPrefix = "/uploads/branding/"
	// BrandingMaxUploadBytes bounds a single uploaded branding asset.
	BrandingMaxUploadBytes int64 = 10 << 20
)

var (
	ErrBrandingInvalidFile = errors.New("unsupported branding image format")
	ErrBrandingTooLarge    = errors.New("branding image is too large")
)

// allowedBrandingExtensions maps the detected content type to the extension
// used on disk. The extension comes from the sniffed content, never from the
// client-supplied filename, so a renamed executable cannot be stored as .png.
var allowedBrandingExtensions = map[string]string{
	"image/jpeg":    ".jpg",
	"image/png":     ".png",
	"image/gif":     ".gif",
	"image/webp":    ".webp",
	"image/svg+xml": ".svg",
}

// SaveBrandingAsset writes an uploaded image into BrandingUploadDir and returns
// its public path. The previous file is not removed here: the option value only
// changes once the caller persists it, and deleting eagerly would leave the site
// pointing at a file that no longer exists if that save never happens. The
// option update path removes the replaced asset instead.
func SaveBrandingAsset(reader io.Reader) (string, error) {
	raw, err := io.ReadAll(io.LimitReader(reader, BrandingMaxUploadBytes+1))
	if err != nil {
		return "", err
	}
	if int64(len(raw)) > BrandingMaxUploadBytes {
		return "", ErrBrandingTooLarge
	}
	if len(raw) == 0 {
		return "", ErrBrandingInvalidFile
	}

	extension, err := brandingExtensionFor(raw)
	if err != nil {
		return "", err
	}

	if err := os.MkdirAll(BrandingUploadDir, 0o755); err != nil {
		return "", fmt.Errorf("create branding upload dir: %w", err)
	}

	name, err := randomBrandingFileName(extension)
	if err != nil {
		return "", err
	}
	target := filepath.Join(BrandingUploadDir, name)
	if err := os.WriteFile(target, raw, 0o644); err != nil {
		return "", fmt.Errorf("write branding asset: %w", err)
	}

	return BrandingURLPrefix + name, nil
}

// DeleteBrandingAsset removes an asset previously stored by SaveBrandingAsset.
// Paths outside BrandingUploadDir are ignored so a configured external URL or
// a static bundled path is never touched.
func DeleteBrandingAsset(path string) {
	path = strings.TrimSpace(path)
	if !strings.HasPrefix(path, BrandingURLPrefix) {
		return
	}
	name := filepath.Base(strings.TrimPrefix(path, BrandingURLPrefix))
	if name == "" || name == "." || name == ".." {
		return
	}
	_ = os.Remove(filepath.Join(BrandingUploadDir, name))
}

// brandingExtensionFor sniffs the real content type. SVG is detected by its
// root element because http.DetectContentType does not recognize it.
func brandingExtensionFor(raw []byte) (string, error) {
	if looksLikeSVG(raw) {
		return allowedBrandingExtensions["image/svg+xml"], nil
	}
	contentType := http.DetectContentType(raw)
	if mediaType, _, ok := strings.Cut(contentType, ";"); ok {
		contentType = strings.TrimSpace(mediaType)
	}
	extension, ok := allowedBrandingExtensions[contentType]
	if !ok {
		return "", ErrBrandingInvalidFile
	}
	return extension, nil
}

func looksLikeSVG(raw []byte) bool {
	head := raw
	if len(head) > 1024 {
		head = head[:1024]
	}
	trimmed := strings.TrimLeft(string(head), " \t\r\n\uFEFF")
	return strings.HasPrefix(trimmed, "<svg") || strings.HasPrefix(trimmed, "<?xml")
}

func randomBrandingFileName(extension string) (string, error) {
	buffer := make([]byte, 16)
	if _, err := rand.Read(buffer); err != nil {
		return "", fmt.Errorf("generate branding file name: %w", err)
	}
	return hex.EncodeToString(buffer) + extension, nil
}
