const { test, expect } = require('@playwright/test');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..');
const fixedPath = path.join(repoRoot, 'output', 'tiny-he-lens.tiff');
const movingPath = path.join(repoRoot, 'output', 'tiny-mip-inverted.tif');

test('loads TIFFs, places landmarks, solves affine, and enables export', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Histology Affine Aligner' })).toBeVisible();

  const fixedInput = page.locator('#fixedInput');
  const movingInput = page.locator('#movingInput');

  await fixedInput.setInputFiles(fixedPath);
  await movingInput.setInputFiles(movingPath);

  await expect(page.locator('#fixedMeta')).toContainText('full');
  await expect(page.locator('#movingMeta')).toContainText('full');

  const addPairBtn = page.getByRole('button', { name: 'Add Landmark Pair' });
  await expect(addPairBtn).toBeEnabled();

  const fixedCanvas = page.locator('#fixedCanvas');
  const movingCanvas = page.locator('#movingCanvas');

  const fixedPoints = [
    { x: 170, y: 140 },
    { x: 530, y: 200 },
    { x: 310, y: 430 },
  ];
  const movingPoints = [
    { x: 190, y: 120 },
    { x: 500, y: 250 },
    { x: 290, y: 420 },
  ];

  for (let i = 0; i < 3; i++) {
    await addPairBtn.click();
    await fixedCanvas.click({ position: fixedPoints[i] });
    await movingCanvas.click({ position: movingPoints[i] });
  }

  const solveBtn = page.getByRole('button', { name: 'Solve Affine' });
  await expect(solveBtn).toBeEnabled();
  await solveBtn.click();

  const resultText = page.locator('#resultText');
  await expect(resultText).toContainText('Affine moving->fixed');
  await expect(resultText).toContainText('RMS residual');

  const exportBtn = page.getByRole('button', { name: 'Export JSON' });
  await expect(exportBtn).toBeEnabled();
});

test('loads large test TIFFs without loader errors', async ({ page }) => {
  const largeFixedPath = path.join(repoRoot, 'test', 'he-registered-to-dapi-shlee.tif');
  const largeMovingPath = path.join(repoRoot, 'test', 'morphology_mip.ome.3.invert.tif');

  await page.goto('/');

  await page.locator('#fixedInput').setInputFiles(largeFixedPath);
  await page.locator('#movingInput').setInputFiles(largeMovingPath);

  const fixedMeta = page.locator('#fixedMeta');
  const movingMeta = page.locator('#movingMeta');

  await expect(fixedMeta).not.toContainText('Failed to load', { timeout: 60000 });
  await expect(movingMeta).not.toContainText('Failed to load', { timeout: 60000 });
  await expect(fixedMeta).toContainText('full', { timeout: 60000 });
  await expect(movingMeta).toContainText('full', { timeout: 60000 });
});
