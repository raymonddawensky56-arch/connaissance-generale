import fs from 'node:fs/promises';
import path from 'node:path';

const DATA_DIR = path.resolve('src/data');
const PUBLIC_DIR = path.resolve('public');
const PUBLIC_IMAGES_DIR = path.join(PUBLIC_DIR, 'images');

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

async function downloadFile(url, destPath) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'GlobalQuizAppBot/1.0 (contact@globalquiz.app)'
    }
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} pour ${url}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  // Crée automatiquement tous les dossiers manquants (public/images/<categorie>)
  await fs.mkdir(path.dirname(destPath), { recursive: true });
  await fs.writeFile(destPath, buffer);
}

async function main() {
  // Crée le dossier principal public/images s'il n'existe pas encore
  await fs.mkdir(PUBLIC_IMAGES_DIR, { recursive: true });

  const jsonFiles = await getJsonFiles(DATA_DIR);
  let downloadedCount = 0;
  let skippedCount = 0;
  let updatedFiles = 0;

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

      // 1. Si le JSON pointe déjà vers une image locale et que le fichier existe -> on ignore
      if (!q.imageUrl.startsWith('http')) {
        const existingLocalPath = path.join(PUBLIC_DIR, q.imageUrl);
        if (await fileExists(existingLocalPath)) {
          skippedCount++;
          continue;
        }
      }

      // 2. Si c'est une URL externe (http / https)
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

        // Télécharge uniquement si le fichier n'existe pas encore (ou est vide)
        if (await fileExists(localFullPath)) {
          skippedCount++;
        } else {
          try {
            console.log(`Téléchargement : ${q.imageUrl} -> public/${localRelativePath}`);
            await downloadFile(q.imageUrl, localFullPath);
            downloadedCount++;
            await new Promise((r) => setTimeout(r, 200));
          } catch (err) {
            console.error(`Échec pour ${q.id} (${q.imageUrl}) :`, err.message);
            continue;
          }
        }

        if (q.imageUrl !== localRelativePath) {
          q.imageUrl = localRelativePath;
          modified = true;
        }
      }
    }

    if (modified) {
      await fs.writeFile(filePath, JSON.stringify(data, null, 2) + '\n', 'utf-8');
      updatedFiles++;
    }
  }

  console.log(
    `\nTerminé ! ${downloadedCount} nouvelles images téléchargées, ${skippedCount} déjà présentes ignorées, ${updatedFiles} fichiers JSON mis à jour.`
  );
}

main().catch(console.error);
