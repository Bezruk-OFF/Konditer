const archiver = require('archiver');
const fs = require('fs');
const path = require('path');

/**
 * Создание резервной копии базы данных и загруженных файлов
 * @param {string} backupDir - Директория для бэкапов
 * @param {string} dataPath - Путь к database.json
 * @param {string} uploadsDir - Директория с загрузками
 * @param {string} qrDir - Директория с QR-кодами
 * @returns {Promise<string>} Имя созданного файла
 */
function createBackup(backupDir, dataPath, uploadsDir, qrDir) {
  return new Promise((resolve, reject) => {
    const filename = `backup-${new Date().toISOString().split('T')[0]}-${Date.now()}.zip`;
    const outputPath = path.join(backupDir, filename);

    // Убедимся, что директория существует
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }

    const output = fs.createWriteStream(outputPath);
    const archive = archiver('zip', { zlib: { level: 9 } });

    output.on('close', () => {
      console.log(`Backup created: ${filename} (${archive.pointer()} bytes)`);
      resolve(filename);
    });

    archive.on('error', (err) => {
      reject(err);
    });

    archive.pipe(output);

    // Добавляем database.json
    if (fs.existsSync(dataPath)) {
      archive.file(dataPath, { name: 'database.json' });
    }

    // Добавляем analytics.json (лежит рядом с database.json)
    const analyticsPath = path.join(path.dirname(dataPath), 'analytics.json');
    if (fs.existsSync(analyticsPath)) {
      archive.file(analyticsPath, { name: 'analytics.json' });
    }

    // Добавляем загрузки
    if (fs.existsSync(uploadsDir)) {
      archive.directory(uploadsDir, 'uploads');
    }

    // Добавляем QR-коды
    if (fs.existsSync(qrDir)) {
      archive.directory(qrDir, 'qr');
    }

    archive.finalize();
  });
}

/**
 * Шаблон имени архива, который создаёт createBackup():
 * backup-YYYY-MM-DD-<timestamp>.zip
 */
const BACKUP_FILENAME_RE = /^backup-\d{4}-\d{2}-\d{2}-\d+\.zip$/;

/**
 * Проверяет, что имя — именно имя архива бэкапа без путей и «..»,
 * чтобы download не выходил за каталог backups.
 * @param {string} name
 * @returns {boolean}
 */
function isSafeBackupName(name) {
  return typeof name === 'string' && BACKUP_FILENAME_RE.test(name);
}

/**
 * Список фактических ZIP-архивов в каталоге бэкапов.
 * Формируется строго с диска: если файл исчез между readdir и stat
 * (ручное удаление), «мёртвая» запись просто пропускается,
 * а не роняет весь список.
 * @param {string} backupsDir - каталог с ZIP
 * @returns {Array<{name: string, size: number, date: string}>} от новых к старым
 */
function listBackups(backupsDir) {
  if (!fs.existsSync(backupsDir)) {
    return [];
  }

  const entries = [];
  for (const file of fs.readdirSync(backupsDir)) {
    if (!file.endsWith('.zip')) continue;

    const fullPath = path.join(backupsDir, file);
    let stat;
    try {
      stat = fs.statSync(fullPath);
    } catch (err) {
      // Файл удалили вручную до того, как мы успели его статить, — пропускаем.
      if (err && err.code === 'ENOENT') continue;
      throw err;
    }
    if (!stat.isFile()) continue; // каталоги с «.zip» в имени — не архивы

    entries.push({
      name: file,
      size: stat.size,
      date: stat.mtime.toISOString(),
    });
  }

  entries.sort((a, b) => new Date(b.date) - new Date(a.date));
  return entries;
}

/**
 * Сверяет произвольные записи о бэкапах (например, из JSON) с диском.
 * Удаляет только подтверждённые записи об отсутствующих архивах:
 * запись убирается, если в ней есть имя файла, а файла на диске нет.
 * Живые файлы не удаляются, записи без имени сохраняются.
 * Исходный массив не мутируется; решение о записи в JSON принимает вызывающий
 * код, и только когда changed === true.
 * @param {Array<{name?: string, filename?: string}>|undefined} records
 * @param {string} backupsDir
 * @returns {{kept: Array, removed: Array, changed: boolean, message: string}}
 */
function reconcileBackupRecords(records, backupsDir) {
  const list = Array.isArray(records) ? records : [];

  if (list.length === 0) {
    return { kept: [], removed: [], changed: false, message: 'Записей о бэкапах нет — очистка не требуется' };
  }

  const onDisk = new Set(
    fs.existsSync(backupsDir) ? fs.readdirSync(backupsDir) : []
  );

  const kept = [];
  const removed = [];

  for (const record of list) {
    const rawName = record && (record.name || record.filename);
    const fileName = typeof rawName === 'string' ? path.basename(rawName) : '';

    if (fileName && !onDisk.has(fileName)) {
      // Подтверждённая «мёртвая» запись: файл на диске отсутствует.
      removed.push(record);
    } else {
      // Файл жив или запись без проверяемого имени — не трогаем.
      kept.push(record);
    }
  }

  const message = removed.length
    ? `Удалено подтверждённых записей о несуществующих архивах: ${removed.length}`
    : 'Все записи подтверждены файлами на диске — очистка не требуется';

  return { kept, removed, changed: removed.length > 0, message };
}

module.exports = { createBackup, listBackups, reconcileBackupRecords, isSafeBackupName };
