const archiver = require('archiver');
const { PassThrough } = require('stream');

/**
 * Build a zip buffer from [{ name, content }] entries.
 * Files are placed under folderName/ so unzipping creates a folder.
 */
function buildZipBuffer(files, folderName = 'download') {
  return new Promise((resolve, reject) => {
    const archive = archiver('zip', { zlib: { level: 9 } });
    const stream = new PassThrough();
    const chunks = [];

    stream.on('data', (c) => chunks.push(c));
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
    archive.on('error', reject);

    archive.pipe(stream);

    const safeFolder = String(folderName || 'download')
      .replace(/[^\w.\- ]+/g, '_')
      .trim() || 'download';

    for (const file of files) {
      if (!file?.name || file.content == null) continue;
      const safeName = String(file.name).replace(/[^\w.\- ,]+/g, '_');
      archive.append(file.content, { name: `${safeFolder}/${safeName}` });
    }

    archive.finalize();
  });
}

function sendZip(res, buffer, filename) {
  const safe = String(filename || 'download.zip').replace(/[^\w.\-]+/g, '_');
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${safe}"`);
  res.setHeader('Content-Length', buffer.length);
  res.send(buffer);
}

module.exports = { buildZipBuffer, sendZip };
