![Photo Editor, with a photo in the frame and the sidebar open](screenshot.png)

# Photo Editor

Edit a photo in the browser and download a PNG or JPEG. The photo stays on your device.

The app is hosted at [photos.lostcause.dev](https://photos.lostcause.dev/). You can also run it locally.

## Use it

1. Open the [hosted app](https://photos.lostcause.dev/), or run it locally. You need Node.js 20 or newer for the local app.

   ```sh
   npm install
   npm run dev
   ```

   Open http://127.0.0.1:4321.
2. Drop, paste, or upload a photo. Pick a size for Instagram, X, Facebook, YouTube, or a custom frame.
3. Adjust exposure and filters, add blur regions, and place a text watermark. Those choices are saved in this browser.
4. Download a PNG or JPEG, or copy the image to the clipboard. The file is built in this browser. The photo is not uploaded.

## What the editor does

The frame can be a social preset or any size from 100 to 5000 pixels on a side. The photo can be moved, scaled, and snapped to the frame.

Adjustments are exposure, brightness, contrast, saturation, hue, blur, grayscale, sepia, shadows, highlights, and black point. Blur can also be limited to one or more regions on the preview.

The watermark is text. The faces shipped with the site are Miriam Libre, Roboto, Playfair Display, Bebas Neue, and Pacifico. Weight, size, color, opacity, and position can be changed. A custom position is dragged on the preview.

JPEG quality applies only when the format is JPEG. Copy to clipboard writes a PNG.

The draft stays in this browser until you remove the image or remove site data. A private window, another device, or a cleared browser does not have a copy. There is no account and no server copy.

## Develop

```sh
npm run build
npm run preview
```

`npm run build` writes the static site to `dist/`. `npm run preview` serves that build at http://127.0.0.1:4321.

## Author

I build this alongside the other open-source projects I write about at [Lost Cause Publication](https://lostcause.dev) and list on [razvan.page](https://razvan.page).

See [CONTRIBUTING.md](CONTRIBUTING.md) to propose a change. Bug reports go to [GitHub issues](https://github.com/LostCausePublication/photos.lostcause.dev/issues). Security reports use [SECURITY.md](SECURITY.md).

This project is released under the [MIT license](LICENSE). Participation is covered by the [code of conduct](CODE_OF_CONDUCT.md).
