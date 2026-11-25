package services

import (
	"html"
	"io"
	"log"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/fidelia/pos-backend/internal/models"
	"gorm.io/gorm"
)

type VerseService interface {
	GetTodayVerse() (*models.Verse, error)
}

type verseService struct {
	db *gorm.DB
}

func NewVerseService(db *gorm.DB) VerseService {
	return &verseService{db: db}
}

func (s *verseService) GetTodayVerse() (*models.Verse, error) {
	loc, err := time.LoadLocation("Asia/Jakarta")
	if err != nil {
		loc = time.Local
	}
	todayKey := time.Now().In(loc).Format("2006-01-02")

	// 1. Cek apakah ayat untuk hari ini sudah tersimpan di database
	var todayVerse models.Verse
	err = s.db.Where("date_key = ?", todayKey).First(&todayVerse).Error
	if err == nil && todayVerse.Verse != "" && !strings.Contains(todayVerse.Verse, "Bacalah ayat Alkitab") {
		return &todayVerse, nil
	}

	// 2. Jika belum ada di database untuk hari ini, coba scrape ayat terbaru dari website bible.com
	scrapedText := s.scrapeVerse()

	// 3. Jika scraping gagal atau tidak dapat terhubung, ambil dari record ayat TERBARU (latest) di database
	if scrapedText == "" || strings.Contains(scrapedText, "Bacalah ayat Alkitab") || strings.Contains(scrapedText, "Client Challenge") {
		var latestVerse models.Verse
		err = s.db.Where("verse NOT LIKE ? AND verse NOT LIKE ? AND verse != ''", "%Bacalah ayat Alkitab%", "%Client Challenge%").
			Order("created_at DESC").First(&latestVerse).Error
		if err == nil && latestVerse.Verse != "" {
			scrapedText = latestVerse.Verse
		} else {
			// Jika belum ada record sama sekali di database, gunakan kumpulan ayat kurasi
			pool := []string{
				"Segala perkara dapat kutanggung di dalam Dia yang memberi kekuatan kepadaku. - Filipi 4:13 (TB)",
				"Sebab Aku ini mengetahui rancangan-rancangan apa yang ada pada-Ku mengenai kamu, demikianlah firman TUHAN, yaitu rancangan damai sejahtera dan bukan rancangan kecelakaan, untuk memberikan kepadamu hari depan yang penuh harapan. - Yeremia 29:11 (TB)",
				"TUHAN adalah gembalaku, takkan kekurangan aku. - Mazmur 23:1 (TB)",
				"Percayalah kepada TUHAN dengan segenap hatimu, dan janganlah bersandar kepada pengertianmu sendiri. - Amsal 3:5 (TB)",
				"Tetapi orang-orang yang menanti-nantikan TUHAN mendapat kekuatan baru: mereka seumpama rajawali yang naik terbang dengan kekuatan sayapnya. - Yesaya 40:31 (TB)",
				"Kuatkan dan teguhkanlah hatimu! Janganlah kecut dan tawar hati, sebab TUHAN, Allahmu, menyertai engkau, ke mana pun engkau pergi. - Yosua 1:9 (TB)",
				"Tetapi carilah dahulu Kerajaan Allah dan kebenarannya, maka semuanya itu akan ditambahkan kepadamu. - Matius 6:33 (TB)",
				"Firman-Mu itu pelita bagi kakiku dan terang bagi jalanku. - Mazmur 119:105 (TB)",
				"Demikianlah tinggal ketiga hal ini, yaitu iman, pengharapan dan kasih, dan yang paling besar di antaranya ialah kasih. - 1 Korintus 13:13 (TB)",
			}
			dayOfYear := time.Now().In(loc).YearDay()
			scrapedText = pool[dayOfYear%len(pool)]
		}
	}

	// 4. Simpan atau perbarui ayat hari ini di database agar tersimpan 1 hari 1 ayat
	if todayVerse.ID != [16]byte{} {
		s.db.Model(&todayVerse).Updates(map[string]interface{}{
			"verse": scrapedText,
		})
		todayVerse.Verse = scrapedText
		return &todayVerse, nil
	}

	newVerse := models.Verse{
		Verse:   scrapedText,
		DateKey: todayKey,
	}

	if err := s.db.Create(&newVerse).Error; err != nil {
		log.Printf("Warning: failed to save verse of the day to DB: %v", err)
	}

	return &newVerse, nil
}

func (s *verseService) scrapeVerse() string {
	url := "https://www.bible.com/id/verse-of-the-day"
	client := &http.Client{
		Timeout: 7 * time.Second,
	}

	req, err := http.NewRequest("GET", url, nil)
	if err != nil {
		log.Printf("Verse scrape request error: %v", err)
		return ""
	}

	req.Header.Set("User-Agent", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")
	req.Header.Set("Accept-Language", "id,en;q=0.9")

	resp, err := client.Do(req)
	if err != nil {
		log.Printf("Verse scrape HTTP error: %v", err)
		return ""
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		log.Printf("Verse scrape returned status %d", resp.StatusCode)
		return ""
	}

	bodyBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		return ""
	}

	htmlContent := string(bodyBytes)

	// 1. Coba ekstrak dari NextJS / Bible.com img alt format: "Kitab Bab:Ayat - Isi Firman"
	imgAltRegex := regexp.MustCompile(`(?i)<img\s+[^>]*alt="([^"]+:\d+(?:-\d+)?\s*-\s*[^"]+)"`)
	if imgMatches := imgAltRegex.FindStringSubmatch(htmlContent); len(imgMatches) > 1 {
		raw := html.UnescapeString(imgMatches[1])
		// Replace all newlines and excessive whitespace with a single space
		spaceRegex := regexp.MustCompile(`[\r\n\t]+|\s{2,}`)
		cleaned := strings.TrimSpace(spaceRegex.ReplaceAllString(raw, " "))
		if cleaned != "" && !strings.Contains(cleaned, "Client Challenge") {
			if !strings.HasSuffix(cleaned, "(TB)") {
				cleaned = cleaned + " (TB)"
			}
			return cleaned
		}
	}

	// 2. Fallback: Regex untuk mencari twitter:description, og:description, atau meta description
	patterns := []string{
		`<meta\s+(?:name|property)=["'](?:twitter:description|og:description)["']\s+content=["'](.*?)["']`,
		`<meta\s+content=["'](.*?)["']\s+(?:name|property)=["'](?:twitter:description|og:description)["']`,
		`<meta\s+name=["']description["']\s+content=["'](.*?)["']`,
	}

	for _, p := range patterns {
		re := regexp.MustCompile(p)
		matches := re.FindStringSubmatch(htmlContent)
		if len(matches) > 1 && strings.TrimSpace(matches[1]) != "" {
			rawText := html.UnescapeString(matches[1])
			spaceRegex := regexp.MustCompile(`[\r\n\t]+|\s{2,}`)
			cleaned := strings.TrimSpace(spaceRegex.ReplaceAllString(rawText, " "))
			if !strings.Contains(cleaned, "Client Challenge") && !strings.Contains(cleaned, "Bacalah ayat Alkitab") {
				if !strings.HasSuffix(cleaned, "(TB)") && !strings.Contains(cleaned, "Alkitab") {
					cleaned = cleaned + " (TB)"
				}
				return cleaned
			}
		}
	}

	return ""
}
