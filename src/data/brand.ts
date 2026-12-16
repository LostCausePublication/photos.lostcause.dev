export const brand = {
  name: 'Photo Editor',
  tagline: 'Free in your browser',
  description:
    'Upload, paste, or drag an image. Resize for Instagram, X, Facebook and YouTube, adjust exposure and filters, blur a region, add a text watermark, then download or copy. The photo stays on your device.',
  url: 'https://photos.lostcause.dev/',
  author: {
    name: 'Razvan Muntian',
    url: 'https://razvan.page',
  },
  repository: 'https://github.com/LostCausePublication/photos.lostcause.dev',
  writing: 'https://lostcause.dev',
  colors: {
    lime: '#C1FA07',
    limeStart: '#B7FF00',
    limeEnd: '#E1EB1C',
    ink: '#171717',
    muted: '#737373',
    line: '#e5e5e5',
    background: '#fafafa',
    surface: '#ffffff',
  },
  fonts: {
    interface: '"Miriam Libre", sans-serif',
    watermark: ['Miriam Libre', 'Roboto', 'Playfair Display', 'Bebas Neue', 'Pacifico'],
  },
  assets: {
    logo: 'https://photos.lostcause.dev/logo.svg',
    brand: 'https://photos.lostcause.dev/media-kit/brand.json',
  },
} as const;
