export type Translations = {
  appName: string;
  // Onboarding
  onbSkip: string;
  onbNext: string;
  onbStart: string;
  onbWelcomeTitle: string;
  onbWelcomeDesc: string;
  onbQrTitle: string;
  onbQrDesc: string;
  onbTransferTitle: string;
  onbTransferDesc: string;
  onbPrivacyTitle: string;
  onbPrivacyDesc: string;
  // Home
  ready: string;
  wifiAndBluetooth: string;
  nearbyDevices: string;
  noDevices: string;
  connectWithQR: string;
  scanDevice: string;
  securityTitle: string;
  securityDesc: string;
  // Host
  qrScreenTitle: string;
  scanInstruction: string;
  pairingHint: string;
  codeTimer: string;
  codeExpired: string;
  orDivider: string;
  scanCamera: string;
  scanCameraHint: string;
  refreshCode: string;
  e2eEncryption: string;
  starting: string;
  waitingPeer: string;
  startError: string;
  backLabel: string;
  // Scan
  scanHint: string;
  cameraPermRequired: string;
  allowPermission: string;
  connecting: string;
  invalidQr: string;
  connectFailed: string;
  cameraNotFound: string;
  // Session
  transferTitle: string;
  pickAndSend: string;
  disconnectLabel: string;
  noTransfers: string;
  receivedFiles: string;
  connectionLost: string;
  speedLabel: string;
  remainingLabel: string;
  transferredLabel: string;
  pauseBtn: string;
  resumeBtn: string;
  cancelBtn: string;
  transferQueue: string;
  connectedLabel: string;
  cancelConfirm: string;
  keepGoing: string;
  connectionSafe: string;
  noActiveTransfer: string;
  goHome: string;
  // Transfer status
  statusPending: string;
  statusActive: string;
  statusCompleted: string;
  statusFailed: string;
  statusCancelled: string;
  // History
  historyTitle: string;
  autoSync: string;
  autoSyncOn: string;
  autoSyncDesc: string;
  recentTransfers: string;
  seeAll: string;
  noHistory: string;
  successLabel: string;
  // Settings
  settingsTitle: string;
  languageLabel: string;
  themeLabel: string;
  darkModeLabel: string;
  lightModeLabel: string;
  systemModeLabel: string;
  largeFileOpt: string;
  largeFileOptOn: string;
  connectionPriority: string;
  connectionPriorityWifi: string;
  verificationLabel: string;
  verificationSha: string;
  checksumVerified: string;
  checksumDesc: string;
  showIntro: string;
  // Tabs
  tabHome: string;
  tabTransfer: string;
  tabHistory: string;
  tabSettings: string;
};

export const TR: Translations = {
  appName: 'ShareQR',
  onbSkip: 'Atla',
  onbNext: 'İleri',
  onbStart: 'Başla',
  onbWelcomeTitle: 'ShareQR’a Hoş Geldin',
  onbWelcomeDesc:
    'Dosyalarını buluta yüklemeden, hesap açmadan, doğrudan cihazdan cihaza aktar.',
  onbQrTitle: 'QR ile Eşleştir',
  onbQrDesc:
    'Bir cihazda QR kodu oluştur, diğeriyle okut. Saniyeler içinde bağlanın.',
  onbTransferTitle: 'Hızlı ve Büyük Dosya',
  onbTransferDesc:
    'GB’larca veriyi aynı Wi-Fi ağı üzerinden gönder. Kesilirse kaldığı yerden devam eder.',
  onbPrivacyTitle: 'Verin Sende Kalır',
  onbPrivacyDesc:
    'Dosyalar hiçbir sunucuya uğramaz, yerel ağında kalır ve CRC32 ile doğrulanır.',
  ready: 'Hazır',
  wifiAndBluetooth: 'Aynı Wi-Fi ağı',
  nearbyDevices: 'Yakındaki Cihazlar',
  noDevices: 'Cihaz bulunamadı',
  connectWithQR: 'QR ile Eşleştir',
  scanDevice: 'Cihaz Tara',
  securityTitle: 'Kararlı ve Güvenilir Aktarım',
  securityDesc:
    'Dosyalar aynı Wi-Fi ağı üzerinden doğrudan cihazdan cihaza aktarılır. Kesintiye dayanıklı, kaldığı yerden devam eder, CRC32 ile doğrulanır.',
  qrScreenTitle: 'QR ile Eşleştir',
  scanInstruction: 'Diğer cihaz bu kodu tarasın',
  pairingHint: 'Eşleştirme için kodu karşı cihazın kamerasına okutun',
  codeTimer: 'Kodun süresi:',
  codeExpired: 'Kodun süresi doldu',
  orDivider: 'veya',
  scanCamera: 'Kamerayı Tara',
  scanCameraHint: 'Karşı cihazın QR kodunu tara',
  refreshCode: 'Kodu Yenile',
  e2eEncryption: 'Kod yalnızca aynı ağdaki cihazlarla eşleşmek için geçerlidir.',
  starting: 'Başlatılıyor…',
  waitingPeer: 'Eşleşme bekleniyor…',
  startError: 'Barındırma başlatılamadı',
  backLabel: 'Geri',
  scanHint: 'Host cihazdaki QR kodunu tarayın',
  cameraPermRequired:
    'QR kodu taramak için kamera izni gerekiyor. Lütfen izin verin.',
  allowPermission: 'İzin Ver',
  connecting: 'Bağlanılıyor…',
  invalidQr: 'Geçersiz QR kodu',
  connectFailed: 'Bağlanılamadı',
  cameraNotFound: 'Kamera bulunamadı',
  transferTitle: 'Dosya Aktarımı',
  pickAndSend: 'Dosya Seç ve Gönder',
  disconnectLabel: 'Bağlantıyı Kes',
  noTransfers: 'Henüz aktarım yok',
  receivedFiles: 'Alınan Dosyalar',
  connectionLost: 'Bağlantı koptu',
  speedLabel: 'Hız',
  remainingLabel: 'Kalan Süre',
  transferredLabel: 'Aktarılan',
  pauseBtn: 'Duraklat',
  resumeBtn: 'Devam Et',
  cancelBtn: 'İptal',
  transferQueue: 'Aktarım Kuyruğu',
  connectedLabel: 'Bağlı',
  cancelConfirm: 'Bu aktarımı iptal etmek istiyor musunuz?',
  keepGoing: 'Vazgeç',
  connectionSafe:
    'Bağlantı stabil • Kesinti durumunda kaldığı yerden devam eder.',
  noActiveTransfer: 'Aktif aktarım yok',
  goHome: 'Ana Sayfaya Dön',
  statusPending: 'Bekliyor',
  statusActive: 'Aktarılıyor',
  statusCompleted: 'Tamamlandı',
  statusFailed: 'Hata',
  statusCancelled: 'İptal',
  historyTitle: 'Senkronizasyon',
  autoSync: 'Otomatik Senkronizasyon',
  autoSyncOn: 'Açık',
  autoSyncDesc: 'Cihazlar bağlandığında otomatik senkronizasyon başlar.',
  recentTransfers: 'Son Aktarımlar',
  seeAll: 'Tümü',
  noHistory: 'Aktarım geçmişi yok',
  successLabel: 'Başarılı',
  settingsTitle: 'Ayarlar',
  languageLabel: 'Dil',
  themeLabel: 'Tema',
  darkModeLabel: 'Karanlık',
  lightModeLabel: 'Aydınlık',
  systemModeLabel: 'Sistem',
  largeFileOpt: 'Büyük Dosya Optimizasyonu',
  largeFileOptOn: 'Açık',
  connectionPriority: 'Bağlantı Türü',
  connectionPriorityWifi: 'Aynı Wi-Fi (TCP)',
  verificationLabel: 'Doğrulama',
  verificationSha: 'CRC32',
  checksumVerified: 'Bütünlük doğrulandı',
  checksumDesc:
    'Alınan dosyalar CRC32 sağlama ile eksiksiz ve bozulmamış şekilde doğrulandı.',
  showIntro: 'Tanıtımı Tekrar Göster',
  tabHome: 'Ana Sayfa',
  tabTransfer: 'Aktarım',
  tabHistory: 'Geçmiş',
  tabSettings: 'Ayarlar',
};

export const EN: Translations = {
  appName: 'ShareQR',
  onbSkip: 'Skip',
  onbNext: 'Next',
  onbStart: 'Get Started',
  onbWelcomeTitle: 'Welcome to ShareQR',
  onbWelcomeDesc:
    'Send files straight from device to device — no cloud upload, no account needed.',
  onbQrTitle: 'Pair with QR',
  onbQrDesc:
    'Show a QR code on one device, scan it with the other. Connected in seconds.',
  onbTransferTitle: 'Fast, Large Files',
  onbTransferDesc:
    'Move gigabytes over the same Wi-Fi network. If it drops, it resumes where it left off.',
  onbPrivacyTitle: 'Your Data Stays Yours',
  onbPrivacyDesc:
    'Files never touch a server — they stay on your local network, verified with CRC32.',
  ready: 'Ready',
  wifiAndBluetooth: 'Same Wi-Fi network',
  nearbyDevices: 'Nearby Devices',
  noDevices: 'No devices found',
  connectWithQR: 'Connect via QR',
  scanDevice: 'Scan Device',
  securityTitle: 'Stable & Reliable Transfer',
  securityDesc:
    'Files transfer directly device-to-device over the same Wi-Fi network. Interruption-resilient, resumes where it left off, verified with CRC32.',
  qrScreenTitle: 'Connect via QR',
  scanInstruction: 'Let the other device scan this code',
  pairingHint: 'Point the other device camera at this code to pair',
  codeTimer: 'Code expires:',
  codeExpired: 'Code expired',
  orDivider: 'or',
  scanCamera: 'Scan Camera',
  scanCameraHint: 'Scan the QR code on the other device',
  refreshCode: 'Refresh Code',
  e2eEncryption: 'The code only works for pairing devices on the same network.',
  starting: 'Starting…',
  waitingPeer: 'Waiting for peer…',
  startError: 'Failed to start hosting',
  backLabel: 'Back',
  scanHint: 'Scan the QR code on the host device',
  cameraPermRequired:
    'Camera permission is required to scan QR codes. Please allow access.',
  allowPermission: 'Allow',
  connecting: 'Connecting…',
  invalidQr: 'Invalid QR code',
  connectFailed: 'Connection failed',
  cameraNotFound: 'Camera not found',
  transferTitle: 'File Transfer',
  pickAndSend: 'Select Files to Send',
  disconnectLabel: 'Disconnect',
  noTransfers: 'No transfers yet',
  receivedFiles: 'Received Files',
  connectionLost: 'Connection lost',
  speedLabel: 'Speed',
  remainingLabel: 'Remaining',
  transferredLabel: 'Transferred',
  pauseBtn: 'Pause',
  resumeBtn: 'Resume',
  cancelBtn: 'Cancel',
  transferQueue: 'Transfer Queue',
  connectedLabel: 'Connected',
  cancelConfirm: 'Do you want to cancel this transfer?',
  keepGoing: 'Keep',
  connectionSafe: 'Connection is stable • Resumes where it left off on interruption.',
  noActiveTransfer: 'No active transfer',
  goHome: 'Go to Home',
  statusPending: 'Pending',
  statusActive: 'Transferring',
  statusCompleted: 'Completed',
  statusFailed: 'Failed',
  statusCancelled: 'Cancelled',
  historyTitle: 'Sync History',
  autoSync: 'Auto Sync',
  autoSyncOn: 'On',
  autoSyncDesc: 'Auto sync starts when devices connect.',
  recentTransfers: 'Recent Transfers',
  seeAll: 'See All',
  noHistory: 'No transfer history',
  successLabel: 'Success',
  settingsTitle: 'Settings',
  languageLabel: 'Language',
  themeLabel: 'Theme',
  darkModeLabel: 'Dark',
  lightModeLabel: 'Light',
  systemModeLabel: 'System',
  largeFileOpt: 'Large File Optimization',
  largeFileOptOn: 'On',
  connectionPriority: 'Connection Type',
  connectionPriorityWifi: 'Same Wi-Fi (TCP)',
  verificationLabel: 'Verification',
  verificationSha: 'CRC32',
  checksumVerified: 'Integrity verified',
  checksumDesc: 'Received files verified intact and uncorrupted via CRC32 checksum.',
  showIntro: 'Show Intro Again',
  tabHome: 'Home',
  tabTransfer: 'Transfer',
  tabHistory: 'History',
  tabSettings: 'Settings',
};

export const TRANSLATIONS = { tr: TR, en: EN } as const;
