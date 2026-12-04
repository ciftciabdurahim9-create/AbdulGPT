# AbdulGPT MCP Server

Bu klasör, AbdulGPT için ayrı çalışan ve başlangıçta yalnızca **salt okunur** araçlar sunan bir MCP sunucusudur. Mevcut uygulamanın kökündeki `server.js`, `package.json` veya `index.html` dosyalarını değiştirmez.

## Araçlar

- `abdulgpt_time`: Türkiye tarih ve saatini verir.
- `abdulgpt_status`: AbdulGPT'nin herkese açık `/api/durum` uç noktasından sınırlı durum bilgisi getirir.
- `abdulgpt_github_info`: GitHub deposunun herkese açık temel bilgilerini getirir.
- `abdulgpt_web_search`: Yalnızca `TAVILY_API_KEY` tanımlanırsa etkinleşir.

Bu ilk sürümde dosya yazma, kod değiştirme, yönetici işlemi veya veritabanı değiştirme aracı yoktur.

## GitHub'a ekleme

Dosyaları mevcut deponun `mcp-server` klasörüne, `feature/free-hybrid-ai` dalına ekle. Ana uygulamanın kökündeki dosyaları değiştirme.

## Render kurulumu

Render'da yeni bir **Web Service** oluştur:

- Repository: `ciftciabdurahim9-create/AbdulGPT`
- Branch: `feature/free-hybrid-ai`
- Root Directory: `mcp-server`
- Build Command: `npm install`
- Start Command: `npm start`

Environment değişkenleri:

- `MCP_TOKEN`: En az 32 karakterlik güçlü ve gizli bir değer.
- `ABDULGPT_STATUS_URL`: `https://abdulgpt.com.tr/api/durum`
- `GITHUB_REPOSITORY`: `ciftciabdurahim9-create/AbdulGPT`
- `TAVILY_API_KEY`: İsteğe bağlı; web araması aracı için gerekir.

`MCP_TOKEN` değerini GitHub'a yükleme. Yalnızca Render'ın Environment bölümüne ekle.

Deploy sonrası sağlık kontrolü: `https://SENIN-MCP-SERVISIN.onrender.com/healthz`

MCP uç noktası: `https://SENIN-MCP-SERVISIN.onrender.com/mcp`

MCP istemcisi bağlanırken `Authorization: Bearer MCP_TOKEN_DEGERI` başlığını göndermelidir.

## Önemli: AbdulGPT sohbetine henüz bağlı değil

Bu klasör MCP sunucusunu oluşturur ve araçları harici MCP istemcilerine sunar. AbdulGPT'nin sohbet ekranının bu araçları kullanması için sonraki aşamada mevcut backend'e bir MCP istemcisi ve model araç çağırma entegrasyonu eklenmelidir. Yalnızca Render'a deploy etmek, AbdulGPT sohbetinin MCP araçlarını otomatik kullanmaya başladığı anlamına gelmez.
