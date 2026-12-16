import type { APIRoute } from 'astro';
import { brand } from '../data/brand';

const page = (path: string) => new URL(path, brand.url).href;

const text = `# ${brand.name}

> ${brand.tagline}. ${brand.description}

${brand.name} is a free static website. It has no account, no backend, and no analytics. The photo, crop, filters, blur regions, and watermark are stored in localStorage on the device. The PNG or JPEG is created in the browser and downloaded as a file. Nothing in the photo is uploaded.

The editor resizes for Instagram, X, Facebook, and YouTube, or a custom size. Adjustments cover exposure, brightness, contrast, saturation, hue, blur, grayscale, sepia, shadows, highlights, and black point. Blur can be limited to regions on the photo. A text watermark uses Miriam Libre, Roboto, Playfair Display, Bebas Neue, or Pacifico.

## Pages

- [Home](${page('./')}): The photo editor.
- [Media kit](${page('media-kit/')}): Name, description, colors, fonts, and logo.
- [Brand file](${page('media-kit/brand.json')}): The same facts as JSON.
- [Terms of use](${page('terms/')}): Free to use. Frontend only.
- [Privacy](${page('privacy/')}): No accounts, no cookies, and no upload. The photo stays on the device.

## Optional

- [Logo](${brand.assets.logo}): The lime mark.
- [Source code](${brand.repository}): The repository.
- [razvan.page](${brand.author.url}): Other projects by the author.
- [Lost Cause Publication](${brand.writing}): Writing that sits alongside this project.
`;

export const GET: APIRoute = () =>
  new Response(text, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
