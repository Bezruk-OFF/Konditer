/**
 * Перенос медиа «Промо» из uploads/about в uploads/promo.
 *
 * Использовать на целевой среде (там, где лежат оригиналы файлов).
 *
 * Режимы:
 *   node scripts/migrate-promo-media.js                — предварительный просмотр (ничего не меняет)
 *   node scripts/migrate-promo-media.js --apply        — копирование файлов и обновление ссылок промо
 *   node scripts/migrate-promo-media.js --apply --backup <путь> — снимок JSON в указанное место
 *
 * Повторный прогон безопасен: URL, уже указывающие в promo, повторно не обрабатываются.
 * Исходные файлы не удаляются — это даёт откат: восстановить JSON из снимка,
 * скопированные файлы в promo при желании удалить вручную.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = path.join(__dirname, "..");
const DB_PATH = path.join(ROOT, "data", "database.json");
const ABOUT_DIR = path.join(ROOT, "public", "img", "uploads", "about");
const PROMO_DIR = path.join(ROOT, "public", "img", "uploads", "promo");
const PUBLIC_URL_PREFIX = "/img/uploads/";

function parseArgs(argv) {
    const args = { apply: false, backup: null };
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === "--apply") args.apply = true;
        else if (argv[i] === "--backup") args.backup = argv[++i] || null;
    }
    return args;
}

function fileHash(absPath) {
    return crypto
        .createHash("sha256")
        .update(fs.readFileSync(absPath))
        .digest("hex");
}

/** Ссылка на файл promo, встречающаяся в других разделах (вне promo.images). */
function findOtherReferences(db, url) {
    const promoCopy = JSON.parse(JSON.stringify(db));
    if (promoCopy.promo && Array.isArray(promoCopy.promo.images)) {
        promoCopy.promo.images = promoCopy.promo.images.filter((i) => i !== url);
    }
    // Убираем promo целиком, чтобы не считать собственным разделом
    delete promoCopy.promo;
    return JSON.stringify(promoCopy).includes(url);
}

function main() {
    const args = parseArgs(process.argv.slice(2));

    const raw = fs.readFileSync(DB_PATH, "utf8");
    const db = JSON.parse(raw);
    const images = Array.isArray(db.promo?.images) ? db.promo.images : [];

    const ready = []; // можно копировать и переключать ссылку
    const alreadyMigrated = []; // ссылка уже в promo
    const missing = []; // нет исходного файла
    const collisions = []; // в promo лежит другой файл с таким именем
    const sharedRefs = []; // на URL ссылаются другие разделы (исходники не удалять!)
    const otherFolders = []; // promo-фото вне about (например, уже logo) — не трогаем

    for (const url of images) {
        if (typeof url !== "string") {
            otherFolders.push({ url, reason: "не строка" });
            continue;
        }
        if (url.startsWith(PUBLIC_URL_PREFIX + "promo/")) {
            alreadyMigrated.push(url);
            continue;
        }
        if (!url.startsWith(PUBLIC_URL_PREFIX + "about/")) {
            otherFolders.push({ url, reason: "вне uploads/about" });
            continue;
        }

        const name = path.basename(url);
        const srcAbs = path.join(ABOUT_DIR, name);
        const dstAbs = path.join(PROMO_DIR, name);

        if (findOtherReferences(db, url)) sharedRefs.push(url);

        if (!fs.existsSync(srcAbs)) {
            if (fs.existsSync(dstAbs)) {
                // файл уже перенесён, а ссылку не обновили — чиним только ссылку
                ready.push({ url, name, srcAbs, dstAbs, copyNeeded: false });
            } else {
                missing.push(url);
            }
            continue;
        }

        if (fs.existsSync(dstAbs)) {
            if (fileHash(srcAbs) === fileHash(dstAbs)) {
                ready.push({ url, name, srcAbs, dstAbs, copyNeeded: false });
            } else {
                collisions.push(url);
            }
            continue;
        }

        ready.push({ url, name, srcAbs, dstAbs, copyNeeded: true });
    }

    console.log("=== Предварительный просмотр переноса медиа «Промо» ===");
    console.log(`Всего изображений в promo.images: ${images.length}`);
    console.log(`Готово к переносу:              ${ready.length}`);
    ready.forEach((r) =>
        console.log(`  ${r.copyNeeded ? "копировать" : "только ссылку"}: ${r.url} → ${PUBLIC_URL_PREFIX}promo/${r.name}`),
    );
    console.log(`Уже в promo:                    ${alreadyMigrated.length}`);
    console.log(`Нет исходника (пропуск, список ниже): ${missing.length}`);
    missing.forEach((u) => console.log(`  ПРОПУСК (нет файла): ${u}`));
    console.log(`Конфликты имён (разный контент): ${collisions.length}`);
    collisions.forEach((u) => console.log(`  КОНФЛИКТ (не трогаем): ${u}`));
    console.log(`Ссылки из других разделов на эти URL (исходники НЕ удалять): ${sharedRefs.length}`);
    sharedRefs.forEach((u) => console.log(`  общая ссылка: ${u}`));
    console.log(`Прочие пути (не переносим):     ${otherFolders.length}`);
    otherFolders.forEach((o) => console.log(`  ${o.url} (${o.reason})`));

    if (!args.apply) {
        console.log("\nРежим просмотра: изменения не выполнены. Добавьте --apply для переноса.");
        return;
    }

    if (!ready.length) {
        console.log("\nНечего переносить (все файлы отсутствуют или уже в promo). JSON не изменён.");
        return;
    }

    if (!fs.existsSync(PROMO_DIR)) fs.mkdirSync(PROMO_DIR, { recursive: true });

    const backupPath =
        args.backup ||
        path.join(ROOT, "data", "database.json.pre-promo-migration.bak");
    fs.copyFileSync(DB_PATH, backupPath);
    console.log(`\nСнимок JSON сохранён: ${backupPath}`);
    console.log("Для отката: вернуть этот файл на место data/database.json, пересоздать страницу и при желании удалить новые копии из uploads/promo. Исходники в uploads/about не удалялись.");

    let changed = 0;
    const newImages = images.map((url) => {
        const entry = ready.find((r) => r.url === url);
        if (!entry) return url;
        if (entry.copyNeeded) {
            fs.copyFileSync(entry.srcAbs, entry.dstAbs);
            console.log(`  скопирован: ${entry.name}`);
        }
        changed++;
        return `${PUBLIC_URL_PREFIX}promo/${entry.name}`;
    });
    db.promo.images = newImages;

    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), "utf8");
    console.log(`Обновлено ссылок промо: ${changed} (порядок сохранён)`);

    // Пересборка публичной страницы (аналогично серверному renderIndex)
    const { renderIndex } = require(path.join(ROOT, "utils", "renderer.js"));
    renderIndex(db)
        .then(() => console.log("Публичная страница пересобрана (public/index.html)."))
        .catch((err) => {
            console.error("Ошибка пересборки страницы:", err.message);
            process.exitCode = 1;
        });
}

main();
