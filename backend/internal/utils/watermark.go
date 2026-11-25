package utils

import (
	"bytes"
	"fmt"
	"image"
	"image/color"
	"image/draw"
	"image/jpeg"
	_ "image/png"
	"io"
	"os"
	"path/filepath"
	"time"

	"golang.org/x/image/font"
	"golang.org/x/image/font/basicfont"
	"golang.org/x/image/math/fixed"
)

// maxImagePixels caps the decoded image size (40 megapixels). A crafted "decompression bomb"
// (for example a 30000x30000 PNG of a few hundred kilobytes) would otherwise allocate several
// gigabytes in image.NewRGBA and take the whole API down.
const maxImagePixels = 40_000_000

// ProcessAndWatermarkImage decodes incoming photo stream/file, stamps server timestamp + employee + status, and saves to destPath.
func ProcessAndWatermarkImage(srcReader io.Reader, destPath string, employeeName, status string, serverTime time.Time) error {
	// Read the payload into memory first: the same bytes are inspected (dimensions) and then
	// decoded, and image.Decode consumes the reader.
	raw, err := io.ReadAll(srcReader)
	if err != nil {
		return fmt.Errorf("failed to read image payload: %w", err)
	}

	cfg, _, err := image.DecodeConfig(bytes.NewReader(raw))
	if err != nil {
		return fmt.Errorf("failed to inspect image: %w", err)
	}
	if cfg.Width <= 0 || cfg.Height <= 0 {
		return fmt.Errorf("invalid image dimensions: %dx%d", cfg.Width, cfg.Height)
	}
	if cfg.Width*cfg.Height > maxImagePixels {
		return fmt.Errorf("image is too large to process: %dx%d (maximum %d pixels)", cfg.Width, cfg.Height, maxImagePixels)
	}

	img, _, err := image.Decode(bytes.NewReader(raw))
	if err != nil {
		return fmt.Errorf("failed to decode image: %w", err)
	}

	bounds := img.Bounds()
	rgba := image.NewRGBA(bounds)
	draw.Draw(rgba, bounds, img, image.Point{}, draw.Src)

	// Location format WIB (UTC+7)
	wibLoc := time.FixedZone("WIB", 7*3600)
	timeWIB := serverTime.In(wibLoc)
	timestampStr := timeWIB.Format("2006-01-02 15:04:05 MST")

	lines := []string{
		fmt.Sprintf("FIDELIA POS ATTENDANCE - %s", status),
		fmt.Sprintf("Name: %s", employeeName),
		fmt.Sprintf("Server Time: %s", timestampStr),
	}

	// Draw semi-transparent dark banner at the bottom
	bannerHeight := 65
	bannerRect := image.Rect(0, bounds.Max.Y-bannerHeight, bounds.Max.X, bounds.Max.Y)
	bannerColor := color.RGBA{R: 0, G: 0, B: 0, A: 180}
	draw.Draw(rgba, bannerRect, &image.Uniform{C: bannerColor}, image.Point{}, draw.Over)

	// Draw watermark text
	textColor := color.RGBA{R: 255, G: 255, B: 255, A: 255}
	pointY := bounds.Max.Y - bannerHeight + 18

	for _, line := range lines {
		d := &font.Drawer{
			Dst:  rgba,
			Src:  image.NewUniform(textColor),
			Face: basicfont.Face7x13,
			Dot:  fixed.Point26_6{X: fixed.I(15), Y: fixed.I(pointY)},
		}
		d.DrawString(line)
		pointY += 18
	}

	// Ensure destination directory exists
	if err := os.MkdirAll(filepath.Dir(destPath), 0755); err != nil {
		return fmt.Errorf("failed to create directory: %w", err)
	}

	out, err := os.Create(destPath)
	if err != nil {
		return fmt.Errorf("failed to create destination file: %w", err)
	}
	defer out.Close()

	// Encode to JPEG with 85% quality
	opts := jpeg.Options{Quality: 85}
	if err := jpeg.Encode(out, rgba, &opts); err != nil {
		return fmt.Errorf("failed to encode watermarked jpeg: %w", err)
	}

	return nil
}

// ProcessAndWatermarkBytes processes image from memory buffer
func ProcessAndWatermarkBytes(data []byte, destPath, employeeName, status string, serverTime time.Time) error {
	reader := bytes.NewReader(data)
	return ProcessAndWatermarkImage(reader, destPath, employeeName, status, serverTime)
}
