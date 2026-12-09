# StepFree

StepFree, Ankara Maltepe’deki örnek çalışma alanında yaya yollarını ve fiziksel engelleri gösteren bir rota planlama prototipidir. Haritadan iki nokta seçerek en kısa rotayı ve engelsiz alternatifi karşılaştırabilirsin.


![Uploading image.png…]()



## Çalıştırma

Node.js 20.19+ (20.x) veya 22.12+ gerekir. Proje dizininde şu komutları çalıştır.

```bash
npm ci
npm run dev
```

Terminalde gösterilen yerel adresi tarayıcıda aç. Üretim derlemesi için `npm run build` çalıştır.

## Haritayı kullanma

- **İnceleme Modu** ile bir yaya yoluna veya engele tıklayıp ayrıntılarını gör.
- **Rota Oluştur** modunda A ve B noktalarını seç. Kartta mesafeleri, tahmini süreleri ve ek mesafeyi karşılaştır.
- **Rotayı Temizle** ile seçili noktaları ve rota çizgilerini kaldır.

## Teknoloji ve veriler

React, TypeScript, Vite, OpenLayers, Material UI ve Redux Toolkit. Altlık OpenStreetMap üzerinden yüklenir. Yaya yolları ve engeller `public/` klasöründeki örnek GeoJSON dosyalarından gelir. Rotalar yaya yollarının özelliklerine göre hesaplanır.
