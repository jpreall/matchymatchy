# matchymatchy

Static browser app for affine landmark alignment between two large histology OME-TIFF images.

## What it does

- Loads two local TIFF/OME-TIFF files in-browser (no backend):
  - `fixed` image (target, usually H&E)
  - `moving` image (fluorescence or other modality to align)
- Lets you create matched landmark pairs by clicking points in each image.
- Solves a least-squares 2D affine transform (`moving -> fixed`) from the landmarks.
- Shows a blended overlay preview using the solved transform.
- Exports `affine_alignment.json` containing:
  - full affine coefficients (`a, b, c, d, tx, ty`)
  - 3x3 homogeneous matrix
  - RMS residual error
  - landmark coordinates used in fitting
  - helper scale fields for downstream pipelines

## Run locally (no server)

Open `index.html` directly in your browser (double-click it or drag it into a browser tab).

- No backend is required.
- No local HTTP server is required.
- TIFF files are selected from the user machine via the file picker and processed in-browser.

## Optional dev/test setup

If you want to run Playwright tests in this repo:

```bash
npm install
npx playwright test
```

## Workflow

1. Load fixed image.
2. Load moving image.
3. Click `Add Landmark Pair`.
4. Select the pair row and click the corresponding point in each image.
5. Repeat for at least 3 non-collinear pairs.
6. Click `Solve Affine`.
7. Adjust overlay alpha and validate alignment.
8. Click `Export JSON`.

## Notes

- The app downsamples each image to a preview size for speed, but solves and exports in full-resolution coordinate space.
- No non-rigid warping is performed (affine only).
- Output format is designed to be easy to map into Xenium/10x-style alignment metadata.
