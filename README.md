# ShareQR

ShareQR, aynı WiFi ağındaki iki cihazın QR kod ile eşleşip aralarında dosya aktarmasını sağlayan bir React Native uygulamasıdır. Aktarım internet veya sunucu olmadan, doğrudan cihazlar arasında ham TCP soketi üzerinden yapılır; büyük dosyalar parça parça (chunk) gönderilir ve yarıda kesilen aktarımlar kaldığı yerden devam edebilir.

## Mimari Özeti

1. **QR eşleşme:** Host cihaz bir TCP sunucusu başlatır ve `{ip, port, token, name}` bilgilerini içeren bir QR kod gösterir. Diğer cihaz QR'ı tarar ve bu adrese TCP ile bağlanır; token ile kimlik doğrulaması yapılır.
2. **TCP oturumu:** El sıkışmadan sonra oturum simetriktir; her iki taraf da dosya gönderebilir.
3. **Chunk + resume protokolü:** Dosyalar 256 KiB'lık parçalar halinde, pencere tabanlı akış kontrolüyle gönderilir. Alıcı, gelen veriyi `.part` dosyasına yazar; bağlantı koparsa aynı dosya tekrar teklif edildiğinde mevcut `.part` boyutundan devam edilir. Aktarım sonunda boyut doğrulaması yapılır.

Ayrıntılı kablo protokolü ve modül API'leri için [DESIGN.md](./DESIGN.md) dosyasına bakın.

## Kurulum

```sh
npm install
cd ios && pod install
```

## Çalıştırma

```sh
npm run android
# veya
npm run ios
```

Uygulama gerçek cihazda test edilmelidir (kamera ve yerel ağ simülatörde sağlıklı çalışmaz). İki cihazın da **aynı WiFi ağında** olması gerekir.

## Kullanım

1. Host cihazda "QR Oluştur" ile QR kodu gösterin.
2. Diğer cihazda QR kodu tarayın; bağlantı otomatik kurulur.
3. "Dosya Seç" ile dosya(lar) seçip gönderin. Her iki cihaz da gönderim yapabilir.

## Alınan Dosyaların Yeri

- **iOS:** Files (Dosyalar) uygulaması > On My iPhone > ShareQR
- **Android:** Uygulamanın Documents dizini (uygulamaya özel depolama alanı)

## Bilinen Sınırlamalar

- Aktarım şifrelenmez; yalnızca güvendiğiniz yerel ağlarda kullanın.
- İki cihaz aynı ağda olmalıdır; internet üzerinden aktarım yapılamaz.
- iOS'ta ilk bağlantıda "Yerel Ağ" izni sorulur; reddedilirse bağlantı kurulamaz.
- AP/client isolation (istemci izolasyonu) etkin olan ağlarda (ör. bazı halka açık WiFi'lar) cihazlar birbirini göremez ve aktarım çalışmaz.

## Sorun Giderme

Bağlanamıyorsanız:

- İki cihazın da aynı WiFi ağında olduğundan emin olun (mobil veri kapalı olsun).
- İzinleri kontrol edin: kamera izni (QR tarama) ve iOS'ta Yerel Ağ izni (Ayarlar > ShareQR).
- Cihazda veya ağda güvenlik duvarı / istemci izolasyonu olup olmadığını kontrol edin.
- QR kodu yeniden oluşturup tekrar deneyin.
