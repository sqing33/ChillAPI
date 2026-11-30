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

package controller

import (
	"errors"
	"net/http"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/service"

	"github.com/gin-gonic/gin"
)

// UploadBrandingAsset stores an uploaded site logo or page background on disk
// and returns its public path. The caller persists that path as the option value;
// the option update removes the asset it replaces.
func UploadBrandingAsset(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, service.BrandingMaxUploadBytes+(1<<20))

	fileHeader, err := c.FormFile("file")
	if err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			common.ApiErrorI18n(c, i18n.MsgBrandingTooLarge)
			return
		}
		common.ApiErrorI18n(c, i18n.MsgBrandingInvalidFile)
		return
	}
	if fileHeader.Size <= 0 || fileHeader.Size > service.BrandingMaxUploadBytes {
		common.ApiErrorI18n(c, i18n.MsgBrandingTooLarge)
		return
	}

	file, err := fileHeader.Open()
	if err != nil {
		common.ApiErrorI18n(c, i18n.MsgBrandingInvalidFile)
		return
	}
	defer file.Close()

	path, err := service.SaveBrandingAsset(file)
	if err != nil {
		if errors.Is(err, service.ErrBrandingTooLarge) {
			common.ApiErrorI18n(c, i18n.MsgBrandingTooLarge)
			return
		}
		if errors.Is(err, service.ErrBrandingInvalidFile) {
			common.ApiErrorI18n(c, i18n.MsgBrandingInvalidFile)
			return
		}
		common.ApiError(c, err)
		return
	}

	common.ApiSuccess(c, gin.H{"path": path})
}
