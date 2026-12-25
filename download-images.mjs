import fs from 'node:fs/promises';
import path from 'node:path';

const DATA_DIR = path.resolve('src/data');
const PUBLIC_DIR = path.resolve('public');
const PUBLIC_IMAGES_DIR = path.join(PUBLIC_DIR, 'images');

const CONCURRENCY = 10; // Télécharge 10 images en parallèle
const TIMEOUT_MS = 5000; // Passe à la suite après 5 secondes sans réponse
const MAX_FILE_SIZE_BYTES = 250 * 1024; // Limite à 250 Ko max par image pour économiser le stockage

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

// Optimise les URLs Wikimedia pour récupérer une version légère (480px) au lieu du fichier original de plusieurs Mo
function getOptimizedUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (url.hostname.includes('wikimedia.org') && url.pathname.includes('/wikipedia/commons/') && !url.pathname.includes('/thumb/')) {
      const parts = url.pathname.split('/');
      const fileName = parts[parts.length - 1];
      url.pathname = url.pathname.replace('/wikipedia/commons/', '/wikipedia/commons/thumb/') + `/480px-${fileName}`;
      return url.toString();
    }
  } catch {
    // Garde l'URL d'origine si non standard
  }
  return rawUrl;
}

async function downloadFile(url, destPath) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const targetUrl = getOptimizedUrl(url);
    const res = await fetch(targetUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'GlobalQuizAppBot/1.0 (contact@globalquiz.app)'
      }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    // Vérifie la taille annoncée avant de télécharger
    const contentLength = Number(res.headers.get('content-length') || 0);
    if (contentLength > MAX_FILE_SIZE_BYTES) {
      throw new Error(`Image trop lourde (${Math.round(contentLength / 1024)} Ko > 250 Ko)`);
    }

    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length > MAX_FILE_SIZE_BYTES) {
      throw new Error(`Image trop lourde (${Math.round(buffer.length / 1024)} Ko > 250 Ko)`);
    }

    await fs.mkdir(path.dirname(destPath), { recursive: true });
    await fs.writeFile(destPath, buffer);
    return buffer.length;
  } finally {
    clearTimeout(timeout);
  }
}

async function main() {
  await fs.mkdir(PUBLIC_IMAGES_DIR, { recursive: true });
  const jsonFiles = await getJsonFiles(DATA_DIR);

  const tasks = [];
  const fileDataMap = new Map();
  let skippedCount = 0;

  for (const filePath of jsonFiles) {
    const raw = await fs.readFile(filePath, 'utf-8');
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      continue;
    }
    if (!Array.isArray(data)) continue;
    fileDataMap.set(filePath, { data, modified: false });

    for (const q of data) {
      if (!q.imageUrl) continue;

      if (!q.imageUrl.startsWith('http')) {
        if (await fileExists(path.join(PUBLIC_DIR, q.imageUrl))) skippedCount++;
        continue;
      }

      const category = q.categoryId || 'misc';
      const urlObj = new URL(q.imageUrl);
      let ext = path.extname(urlObj.pathname).toLowerCase();
      if (!['.jpg', '.jpeg', '.png', '.webp', '.svg'].includes(ext)) ext = '.jpg';

      const safeId = (q.id || path.basename(urlObj.pathname, ext)).replace(/[^a-zA-Z0-9_-]/g, '_');
      const fileName = `${safeId}${ext}`;
      const localRelativePath = `images/${category}/${fileName}`;
      const localFullPath = path.join(PUBLIC_IMAGES_DIR, category, fileName);

      if (await fileExists(localFullPath)) {
        skippedCount++;
        if (q.imageUrl !== localRelativePath) {
          q.imageUrl = localRelativePath;
          fileDataMap.get(filePath).modified = true;
        }
      } else {
        tasks.push({ filePath, q, localRelativePath, localFullPath });
      }
    }
  }

  console.log(`${tasks.length} images à vérifier (${skippedCount} déjà présentes)...`);

  let downloadedCount = 0;
  let failedCount = 0;
  let totalBytes = 0;

  for (let i = 0; i < tasks.length; i += CONCURRENCY) {
    const batch = tasks.slice(i, i + CONCURRENCY);
    await Promise.all(
      batch.map(async ({ filePath, q, localRelativePath, localFullPath }) => {
        try {
          const size = await downloadFile(q.imageUrl, localFullPath);
          q.imageUrl = localRelativePath;
          fileDataMap.get(filePath).modified = true;
          downloadedCount++;
          totalBytes += size;
        } catch (err) {
          // Passe l'image qui ne répond pas ou qui est trop lourde sans bloquer le script
          failedCount++;
          console.log(`Ignorée (${q.id}) : ${err.message}`);
        }
      })
    );
  }

  let updatedFiles = 0;
  for (const [filePath, { data, modified }] of fileDataMap.entries()) {
    if (modified) {
      await fs.writeFile(filePath, JSON.stringify(data, null, 2) + '\n', 'utf-8');
      updatedFiles++;
    }
  }

  const totalMb = (totalBytes / (1024 * 1024)).toFixed(2);
  console.log(
    `\nTerminé en un éclair ! ${downloadedCount} téléchargées (${totalMb} Mo ajoutés), ${skippedCount} déjà présentes, ${failedCount} ignorées (sans réponse ou trop lourdes), ${updatedFiles} JSON mis à jour.`
  );
}

main().catch(console.error);
