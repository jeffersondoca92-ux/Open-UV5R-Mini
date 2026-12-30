// The apps for computers and phones (github.com/MegaTheLEGEND/Open-UV5R-Mini-Native): which one fits this device, and
// whether the page is already inside one of them.
export const REPO = 'MegaTheLEGEND/Open-UV5R-Mini-Native';
export const RELEASES = `https://github.com/${REPO}/releases/latest`;

// the apps serve the pages from the device itself, always at this address
export const inApp = location.hostname === '127.0.0.1' && location.port === '47825';

// '' where there is no app: iPhone, iPad, Chromebook and the unknown
export function system(ua = navigator.userAgent, touches = navigator.maxTouchPoints) {
  if (/iPad|iPhone|iPod|CrOS/.test(ua)) return '';
  if (/Android/.test(ua)) return 'Android';
  if (/Windows/.test(ua)) return 'Windows';
  if (/Macintosh/.test(ua)) return touches > 1 ? '' : 'macOS';     // an iPad says it is a Mac
  if (/Linux/.test(ua)) return 'Linux';
  return '';
}

// the downloads, the usual one of each system first; `end` matches the file's name in a release
export const FILES = [
  { os: 'Windows', end: /-Setup-[\d.]+\.exe$/, label: 'Windows installer' },
  { os: 'Windows', end: /-portable\.exe$/, label: 'Windows, without installing' },
  { os: 'macOS', end: /-arm64\.dmg$/, label: 'Mac with an Apple chip' },
  { os: 'macOS', end: /-x64\.dmg$/, label: 'Mac with an Intel chip' },
  { os: 'Linux', end: /\.AppImage$/, label: 'Linux AppImage' },
  { os: 'Linux', end: /\.deb$/, label: 'Debian and Ubuntu package' },
  { os: 'Android', end: /\.apk$/, label: 'Android APK' },
];
