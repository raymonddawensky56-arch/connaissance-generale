import fs from 'node:fs/promises';
import path from 'node:path';

const DATA_DIR = path.resolve('src/data');
const PUBLIC_DIR = path.resolve('public');
const PUBLIC_IMAGES_DIR = path.join(PUBLIC_DIR, 'images');

const MAX_ATTEMPTS = 20; // Tente jusqu'à 20 fois par image
const TIMEOUT_MS = 15000; // 15 secondes max par tentative
const DELAY_BETWEEN_IMAGES_MS = 1500; // Pause de 1.5s entre chaque image
const MAX_FILE_SIZE_BYTES = 300 * 1024; // 300 Ko max par image

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJsonFiles(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await getJsonFiles(fullPath)));
    } else if (entry.name.endsWith('.json')) {
      files.push(fullPath);
    }
  }
  return files;
}

async function fileExists(filePath) {
  try {
    const stat = await fs.stat(filePath);
    return stat.size > 0;
  } catch {
    return false;
  }
}

function getOptimizedUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (url.hostname.includes('wikimedia.org')) {
      if (url.pathname.includes('/Special:FilePath/')) {
        if (!url.searchParams.has('width')) {
          url.searchParams.set('width', '480');
        }
        return url.toString();
      }
      if (url.pathname.includes('/wikipedia/commons/') && !url.pathname.includes('/thumb/')) {
        const parts = url.pathname.split('/');
        const fileName = parts[parts.length - 1];
        url.pathname =
          url.pathname.replace('/wikipedia/commons/', '/wikipedia/commons/thumb/') +
          `/480px-${fileName}`;
        return url.toString();
      }
    }
  } catch {
    // Garde l'URL d'origine
  }
  return rawUrl;
}

async function downloadWithRetries(rawUrl, destPath, questionId) {
  const targetUrl = getOptimizedUrl(rawUrl);

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const res = await fetch(targetUrl, {
        signal: controller.signal,
        redirect: 'follow',
        headers: {
          'User-Agent': 'GlobalQuizAppBot/1.0 (https://github.com; educational-quiz)',
          'Accept': 'image/webp,image/jpeg,image/png,*/*'
        }
      });

      if (res.status === 429 || res.status >= 500) {
        clearTimeout(timeout);
        const retryAfter = res.headers.get('retry-after');
        const waitMs = retryAfter && !Number.isNaN(Number(retryAfter))
          ? Math.min(Number(retryAfter) * 1000, 30000)
          : Math.min(attempt * 3000, 20000);

        console.log(`[TENTATIVE ${attempt}/${MAX_ATTEMPTS}] HTTP ${res.status} pour ${questionId} — attente ${waitMs / 1000}s...`);
        if (attempt < MAX_ATTEMPTS) {
          await sleep(waitMs);
          continue;
        }
        throw new Error(`HTTP ${res.status} après ${MAX_ATTEMPTS} tentatives`);
      }

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.toLowerCase().startsWith('image/')) {
        throw new Error(`Format non image (${contentType})`);
      }

      const buffer = Buffer.from(await res.arrayBuffer());
      if (buffer.length === 0) {
        throw new Error('Fichier vide');
      }
      if (buffer.length > MAX_FILE_SIZE_BYTES) {
        throw new Error(`Trop lourde (${Math.round(buffer.length / 1024)} Ko > 300 Ko)`);
      }

      await fs.mkdir(path.dirname(destPath), { recursive: true });
      await fs.writeFile(destPath, buffer);
      return buffer.length;
    } catch (err) {
      clearTimeout(timeout);
      if (attempt < MAX_ATTEMPTS && (err.name === 'AbortError' || err.message.includes('fetch'))) {
        const waitMs = Math.min(attempt * 2000, 15000);
        console.log(`[TENTATIVE ${attempt}/${MAX_ATTEMPTS}] Délai/réseau pour ${questionId} — nouvel essai dans ${waitMs / 1000}s...`);
        await sleep(waitMs);
        continue;
      }
      throw err;
    } finally {
      clearTimeout(timeout);
    }
  }
}

async function main() {
  await fs.mkdir(PUBLIC_IMAGES_DIR, { recursive: true });
  const jsonFiles = await getJsonFiles(DATA_DIR);

  let downloadedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;
  let updatedFiles = 0;
  let totalBytes = 0;

  for (const filePath of jsonFiles) {
    const raw = await fs.readFile(filePath, 'utf-8');
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      continue;
    }
    if (!Array.isArray(data)) continue;
    let modified = false;

    for (const q of data) {
      if (!q.imageUrl) continue;

      // 1. Ignore si c'est déjà un chemin local existant
      if (!q.imageUrl.startsWith('http')) {
        const cleanRel = q.imageUrl.replace(/^\/+/, '');
        if (await fileExists(path.join(PUBLIC_DIR, cleanRel))) {
          skippedCount++;
          continue;
        }
      }

      // 2. Télécharge uniquement les URLs restantes une par une
      if (q.imageUrl.startsWith('http')) {
        const category = q.categoryId || 'misc';
        const urlObj = new URL(q.imageUrl);
        let ext = path.extname(urlObj.pathname).toLowerCase();
        if (!['.jpg', '.jpeg', '.png', '.webp', '.svg'].includes(ext)) {
          ext = '.jpg';
        }

        const safeId = (q.id || path.basename(urlObj.pathname, ext)).replace(/[^a-zA-Z0-9_-]/g, '_');
        const fileName = `${safeId}${ext}`;
        const localRelativePath = `images/${category}/${fileName}`;
        const localFullPath = path.join(PUBLIC_IMAGES_DIR, category, fileName);

        // Si le fichier existe déjà sur le disque, on met juste le JSON à jour sans retélécharger
        if (await fileExists(localFullPath)) {
          q.imageUrl = localRelativePath;
          modified = true;
          skippedCount++;
          continue;
        }

        try {
          const size = await downloadWithRetries(q.imageUrl, localFullPath, q.id);
          q.imageUrl = localRelativePath;
          modified = true;
          downloadedCount++;
          totalBytes += size;
          console.log(`[OK] ${q.id} -> public/${localRelativePath} (${Math.round(size / 1024)} Ko)`);
        } catch (err) {
          failedCount++;
          console.log(`[IGNORÉE] ${q.id} (${q.imageUrl}) : ${err.message}`);
        }

        await sleep(DELAY_BETWEEN_IMAGES_MS);
      }
    }

    if (modified) {
      await fs.writeFile(filePath, JSON.stringify(data, null, 2) + '\n', 'utf-8');
      updatedFiles++;
    }
  }

  const totalMb = (totalBytes / (1024 * 1024)).toFixed(2);
  console.log(
    `\nTerminé ! ${downloadedCount} nouvelles images téléchargées (${totalMb} Mo), ${skippedCount} déjà présentes, ${failedCount} ignorées, ${updatedFiles} JSON mis à jour.`
  );
}

main().catch(console.error);
