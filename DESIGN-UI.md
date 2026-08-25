# ShareQR — UI/UX Specification (v2 redesign)

Reference: "SyncBridge" mockup — dark glassy fintech-style, vivid blue→cyan gradient accents, glow effects, bottom tab bar. Must support **light + dark mode** and **Turkish + English** localization.

## Design tokens (`src/theme/tokens.ts`)

Two token sets, identical shape:

```ts
export interface ThemeTokens {
  bg: string; card: string; cardInner: string; cardBorder: string;
  primary: string; primarySoft: string;           // soft = tinted bg for icon boxes
  gradientStart: string; gradientEnd: string;      // buttons, progress fills
  glow: string;                                    // cyan glow (QR border, icon halos)
  success: string; successSoft: string;
  danger: string; dangerSoft: string;
  warning: string; warningSoft: string;
  text: string; textSecondary: string; textMuted: string;
  tabBarBg: string; tabActive: string; tabInactive: string;
  divider: string;
  qrCardBg: string;                                // always near-white (QR contrast)
  statusBarStyle: 'light-content' | 'dark-content';
}
```

DARK: bg `#0A0F16`, card `#121A26`, cardInner `#0E1520`, cardBorder `rgba(148,163,184,0.10)`,
primary `#2E7CF6`, primarySoft `rgba(46,124,246,0.14)`, gradientStart `#2563EB`, gradientEnd `#38BDF8`,
glow `#22D3EE`, success `#22C55E`, successSoft `rgba(34,197,94,0.13)`, danger `#EF4444`,
dangerSoft `rgba(239,68,68,0.13)`, warning `#F59E0B`, warningSoft `rgba(245,158,11,0.13)`,
text `#EDF2F9`, textSecondary `#94A3B8`, textMuted `#5B6B80`, tabBarBg `#0C121B`,
tabActive `#3B96FF`, tabInactive `#5B6B80`, divider `rgba(148,163,184,0.08)`, qrCardBg `#FFFFFF`.

LIGHT: bg `#F3F6FB`, card `#FFFFFF`, cardInner `#F6F8FC`, cardBorder `rgba(15,23,42,0.07)`,
primary `#2563EB`, primarySoft `rgba(37,99,235,0.10)`, gradientStart `#2563EB`, gradientEnd `#0EA5E9`,
glow `#0EA5E9`, success `#16A34A`, successSoft `rgba(22,163,74,0.10)`, danger `#DC2626`,
dangerSoft `rgba(220,38,38,0.10)`, warning `#D97706`, warningSoft `rgba(217,119,6,0.12)`,
text `#0F172A`, textSecondary `#475569`, textMuted `#94A3B8`, tabBarBg `#FFFFFF`,
tabActive `#2563EB`, tabInactive `#94A3B8`, divider `rgba(15,23,42,0.06)`, qrCardBg `#FFFFFF`.

Radii: card 18, button 14, iconBox 12, chip/pill 999. Card padding 16. Screen padding 16.
Type scale: screenTitle 28/bold, navTitle 17/semibold, cardTitle 16/semibold, body 14, caption 12, bigPercent 56/800, statValue 15/semibold, statLabel 12/muted.
Dark cards: no shadow, rely on border. Light cards: soft shadow (`shadowOpacity 0.06, radius 12, offset {0,4}`, elevation 2).
Glow (dark only, subtle on light): `shadowColor: glow, shadowOpacity 0.35, shadowRadius 16` + 1px glow-tinted border.

## Theme system (`src/theme/index.ts`)

- `useSettingsStore` (zustand + persist via AsyncStorage): `{ themeMode: 'system'|'light'|'dark', language: 'tr'|'en', setThemeMode, setLanguage }`. Initial language: from `Intl.DateTimeFormat().resolvedOptions().locale` startsWith 'tr' → 'tr' else 'en'.
- `useTheme(): { tokens: ThemeTokens, scheme: 'light'|'dark' }` — combines store.themeMode with `useColorScheme()`.
- StatusBar style follows theme.

## i18n (`src/i18n/`)

No library. `tr.ts` + `en.ts`: `export const tr = { ... } satisfies Record<TranslationKey, string>`; `index.ts` defines the key union from `en`, `useT()` hook returns `t(key, params?)` with `{param}` interpolation. ALL user-visible strings go through `t()`. Keys are grouped by screen prefix (`home.title`, `host.expires`, ...). Include date-ish helpers: `common.today`, `common.yesterday` for history rows.

## Icons (`src/components/Icon.tsx`)

Single component over `react-native-svg` (already installed) — NO new icon/font dependency. Feather-style 24×24 stroke paths (strokeWidth 2, round caps), `name` union: `home, transfers, history, settings, qr, scan, camera, wifi, refresh, shield, check, checkCircle, x, xCircle, pause, play, chevronRight, chevronLeft, info, file, fileZip, smartphone, link, upload, download, sun, moon, globe, folder, clock, alertCircle`. Props: `name, size=24, color, strokeWidth?`.

## Shared components (`src/components/`)

- `Card` — surface, border, radius, optional `glow` prop.
- `GradientButton` — SVG `<LinearGradient>` rounded-rect background (via `react-native-svg` absolute fill), label + optional left icon + optional right chevron, `disabled` (0.5 opacity), pressed (0.85). Height 54.
- `GhostButton` — cardInner bg + border, same layout.
- `IconBox` — rounded square (44) with tinted bg (`primarySoft` etc.) + Icon.
- `StatusPill` — small pill: success/danger/warning/neutral variants (label + tiny icon).
- `ProgressBar` — track `cardInner`, fill = SVG gradient rect, radius 999, height 10, animated width (Animated).
- `SectionHeader` — 15/semibold title + optional right action (text or icon button).
- `ListRow` — IconBox + title/subtitle + right accessory slot; pressable optional.
- `StatChip` — tiny bordered chip with icon + two-line micro text (design's "Parçalı Aktarım / 512 parçalı").
- `ScreenHeader` — back button, centered navTitle, right slot.
- `EmptyState` — Icon in soft circle + title + caption.
- `format.ts` — `formatBytes`, `formatSpeed`, `formatEta(seconds)` (`mm:ss` / `hh:mm:ss`), `formatCountdown(ms)`, `formatHistoryDate(ts, t)` (Bugün/Dün + HH:mm).

## Navigation (`src/navigation/index.tsx`)

Root native-stack: `Tabs` (headerShown false) + `Host` + `Scan` (slide-up presentation).
Bottom tabs (`@react-navigation/bottom-tabs`): Home / Transfer / History / Settings — custom styling: tabBarBg, no top border (hairline divider color), Icon per tab, labels via `t()`. Active tint `tabActive`.

## Screens

### `HomeScreen` (tab: Ana Sayfa / Home)
- Header row: `ShareQR` screenTitle + gear icon button → Settings tab.
- **Status card**: green check IconBox + `t('home.ready')` ("Hazır"/"Ready") + subtitle: WiFi connected → `t('home.sameWifiHint')` + IP; no WiFi → warning variant ("WiFi bağlantısı yok"). Right: wifi icon (primary when connected, muted otherwise). Poll IP via `getWifiIpAddress()` on focus.
- **Primary CTA**: GradientButton `qr` icon — `t('home.pairWithQr')` → navigate Host.
- **Secondary**: GhostButton `camera` icon — `t('home.scanQr')` → navigate Scan.
- **Security card**: shield IconBox (glow) + `t('home.secureTitle')` + `t('home.secureDesc')` (kesintiye dayanıklı, kaldığı yerden devam eden parçalı aktarım — DO NOT claim end-to-end encryption; be honest: "doğrudan cihazdan cihaza yerel ağ aktarımı").
- **Recent transfers** (if history non-empty): SectionHeader `t('home.recent')` + action `t('common.seeAll')` → History tab; top 3 history rows (compact ListRow + StatusPill).

### `HostScreen` (stack: QR ile Eşleştir / Pair with QR)
- ScreenHeader back + `t('host.title')` + info icon (Alert explaining same-WiFi requirement).
- Heading center: `t('host.scanThisCode')` + subtitle `t('host.scanThisCodeDesc')`.
- **QR card**: white rounded card (glow border cyan), QRCode size 240 of `JSON.stringify(qrPayload)`; centered overlay logo: 44 blue rounded square with `link` icon (QR `ecl="H"`).
- Under QR: `t('host.expiresIn')` + `mm:ss` countdown (from `hostInfo.expiresAt`). At 0 → QR blurs out (overlay on card: `t('host.expired')` + small refresh button), hosting keeps listening but token invalid.
- Divider `t('common.or')`.
- **Dashed card** (borderStyle dashed, cardInner): `camera` icon + `t('host.scanInstead')` + caption → replace to Scan.
- GradientButton `refresh` icon `t('host.refreshCode')` → `SessionManager.shared.refreshToken()` (new token + expiry, same server).
- Footer: shield mini icon + `t('host.footerNote')` ("Aktarım yerel ağ üzerinde doğrudan cihazlar arasında yapılır").
- Store mode → 'connected': `navigation.replace('Tabs', { screen: 'Transfer' })`. Unmount while still 'hosting' → disconnect().

### `ScanScreen` (stack)
- Full-bleed camera; dark overlay with cut-out square (280) drawn with 4 corner brackets (glow color); ScreenHeader overlaid (back + `t('scan.title')`).
- Caption under frame: `t('scan.hint')`.
- Permission denied → EmptyState + GradientButton `t('scan.grantPermission')`.
- On scan: validate payload; invalid → inline toast-ish error card, re-arm after 2s. Valid → connecting overlay (ActivityIndicator + `t('scan.connecting')`); success → replace to Tabs/Transfer; failure → error card + re-arm.
- QR expired on host side → HELLO_ACK error surfaces here (`t('scan.expiredOrWrong')`).

### `TransferScreen` (tab: Aktarım / Transfers)
Not connected → EmptyState (`link` icon, `t('transfer.notConnected')`, caption) + two buttons (pair / scan) reusing Home CTAs (smaller).
Connected:
- **Devices card**: left: smartphone IconBox + own `getDeviceName()` + `t('transfer.roleSender')`/receiver caption (dynamic: sending→"Gönderiyor", receiving→"Alıyor", idle→"Bağlı"); center: link icon in gradient circle + 3 animated dots each side (opacity loop) while any transfer active; right: peer device. Disconnect: small ghost icon-button (x) top-right of card → confirm Alert → disconnect + (stay on tab, shows empty state).
- **Active transfer hero card** (topmost non-terminal transfer): IconBox `fileZip`/`file` + name (ellipsizeMode middle) + size caption; big gradient percent text (56/800 — solid `primary` acceptable if gradient text is heavy; prefer MaskedView-free solid); ProgressBar; stats row 3 columns: `t('transfer.speed')` `42.6 MB/s` / `t('transfer.timeLeft')` `formatEta((size-bytes)/bps)` / `t('transfer.transferred')` `3.26 GB / 4.80 GB`.
- **Chips row**: StatChip `t('transfer.chunked')` + `{n} t('transfer.parts')` (ceil(size/CHUNK_SIZE)); StatChip `t('transfer.verification')` + `CRC32`; StatChip `t('transfer.autoResume')` + `t('common.on')`.
- **Send button**: GradientButton `upload` icon `t('transfer.pickAndSend')` → document picker flow (keepLocalCopy) → sendFiles.
- **Queue**: SectionHeader `t('transfer.queue')` (+count). Rows: ListRow icon + name + `size • status`; right: active→pause/play toggle icon-button, pending→clock icon, terminal→StatusPill. Cancel via swipe? NO — right ✕ small button next to pause (keep simple).
- **Action row** (for active transfer): three equal buttons — Duraklat (`pause`, cardInner), Devam Et (`play`, successSoft, disabled unless paused), İptal (`xCircle`, dangerSoft). Wired to pauseTransfer/resumeTransfer/cancelTransfer.
- Footer caption: shield mini + `t('transfer.footerNote')` ("Bağlantı kesilirse aktarım kaldığı yerden devam eder").
- KeepAwake rendered while any transfer active.

### `HistoryScreen` (tab: Geçmiş / History)
- ScreenTitle `t('history.title')`.
- **Summary card** (if last completed receive verified): green Card — checkCircle IconBox + `t('history.checksumOk')` + caption `t('history.checksumOkDesc')`.
- SectionHeader `t('history.recent')`. FlatList of persisted history entries: IconBox (upload/download), name, `size • peer`, right: StatusPill (`t('status.completed')`/failed/cancelled) + caption `formatHistoryDate`. Empty → EmptyState.
- Received-file rows pressable → Alert with saved path (`t('history.savedTo')`).
- Header right: `t('common.clear')` text button → confirm → clear history (does NOT delete files).

### `SettingsScreen` (tab: Ayarlar / Settings)
- ScreenTitle `t('settings.title')`.
- **Appearance card**: ListRow `sun/moon` `t('settings.theme')` → inline 3-segment control (Sistem/Açık/Koyu ↔ System/Light/Dark).
- **Language card**: ListRow `globe` `t('settings.language')` → 2-segment (Türkçe/English). Switching updates ALL UI instantly.
- **Info card** (static rows, chevronless): `t('settings.connection')`: `t('settings.connectionValue')` ("Aynı WiFi ağı (TCP)"); `t('settings.chunkSize')`: `256 KB`; `t('settings.verification')`: `CRC32`; `t('settings.savedLocation')`: platform text (iOS: "Dosyalar > ShareQR", Android: app documents path).
- **About card**: app name + version + one-liner.

## Functional additions (contracts updated in src/constants.ts + src/protocol/types.ts by the orchestrator — DO NOT redefine)

1. **Pause/Resume (sender-side)**: `FileSender.pause()` stops the chunk pump (keeps state); `resume()` restarts it. New `TransferStatus` value `'paused'`. `TransferSession.pauseTransfer(fileId)` / `resumeTransfer(fileId)`; `SessionManager` delegates. Only outgoing 'active'/'paused' transfers; receivers ignore. PING keepalive already prevents idle-timeout while paused.
2. **CRC32 tail verification**: `src/services/crc32.ts` — table-based incremental `class Crc32 { update(buf: Buffer): void; digest(): number }` + tests. Sender accumulates CRC over every chunk payload it sends this session (i.e. bytes from `resumeOffset`); `FILE_DONE` payload gains `tailCrc: number` (uint32) and `tailFrom: number` (the resumeOffset it covers). Receiver accumulates CRC over every appended chunk since its `resumeOffset` (=== tailFrom); on FILE_DONE compares size AND (tailFrom matches its own resumeOffset AND tailCrc equal) → mismatch: `FILE_FAIL 'crc mismatch'` + `deletePartial` (part is corrupt, do not keep). `parseFileDone` validates the new required fields. Both ends are this same app — no backward compat needed.
3. **QR token TTL**: `TOKEN_TTL_MS = 120_000` in constants. `HostInfo` gains `expiresAt: number` (epoch ms). Host rejects HELLO when `Date.now() > expiresAt` (HELLO_ACK `{ok:false, error:'token expired'}`) — ONLY for new pairings; an established session is unaffected. `SessionManager.refreshToken(): HostInfo` — new token + expiresAt on the live server, updates store.hostInfo.
4. **Persistent history**: `src/store/useHistoryStore.ts` (zustand persist + AsyncStorage): `HistoryEntry { id: string; name: string; size: number; direction: TransferDirection; peerName: string; status: 'completed'|'failed'|'cancelled'; at: number; savedPath?: string }`, `add(entry)`, `clear()`, max 100 entries (trim oldest). `TransferSession` appends on every terminal transfer state.
5. **Store additions**: `useSessionStore` unchanged shape except transfers may now carry `'paused'`.

## Rules

- Every string via `t()`. Every color via `useTheme().tokens`. No hex literals inside screens/components (tokens.ts only).
- No new native deps beyond: `@react-navigation/bottom-tabs`, `@react-native-async-storage/async-storage` (installed by orchestrator). Icons/gradients = react-native-svg only.
- All layout must look correct in BOTH themes and BOTH languages (longer English/Turkish strings — no fixed widths on labels).
- Animations: RN `Animated` only (progress width, connecting dots, pulse) — no reanimated.
