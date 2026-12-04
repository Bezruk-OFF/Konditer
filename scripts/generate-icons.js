/**
 * Скрипт разовой генерации системы иконок.
 *
 * Запуск: npm run icons
 *
 * Источник выбирается так:
 *   1. settings.logoImage из data/database.json, если это SVG;
 *   2. public/img/logo-source.svg (deployable-копия логотипа);
 *   3. settings.logoImage, если это растровое изображение.
 * Дополнительно синхронизируется public/site.webmanifest.
 */

const fs = require("fs");
const path = require("path");
const { generateIcons, syncWebManifest } = require("../utils/iconGenerator");

const ROOT = path.join(__dirname, "..");
const DATA_PATH = path.join(ROOT, "data", "database.json");
const SOURCE_SVG = path.join(ROOT, "public", "img", "logo-source.svg");

/**
 * Читает настройки из базы данных (не падает при ошибке).
 * @returns {Object}
 */
function readSettings() {
    try {
        const db = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
        return db.settings || {};
    } catch {
        return {};
    }
}

/**
 * Определяет оптимальный источник логотипа.
 * @param {Object} settings
 * @returns {{path:string, isVector:boolean}}
 */
function resolveSource(settings) {
    const logoImage = settings.logoImage || "";
    if (logoImage && /\.svg($|\?)/i.test(logoImage)) {
        const abs = path.join(ROOT, "public", logoImage.replace(/^\//, ""));
        if (fs.existsSync(abs)) return { path: abs, isVector: true };
    }

    if (fs.existsSync(SOURCE_SVG)) {
        return { path: SOURCE_SVG, isVector: true };
    }

    if (logoImage) {
        const abs = path.join(ROOT, "public", logoImage.replace(/^\//, ""));
        if (fs.existsSync(abs)) return { path: abs, isVector: false };
    }

    throw new Error("Не найден источник логотипа для генерации иконок");
}

async function main() {
    const settings = readSettings();
    const source = resolveSource(settings);
    console.log(`Источник логотипа: ${path.relative(ROOT, source.path)}`);

    const files = await generateIcons(source.path, settings);
    console.log("Сгенерированы иконки:");
    files.forEach((f) => console.log(`  public/${f}`));

    const manifestUpdated = await syncWebManifest(settings);
    console.log(
        manifestUpdated
            ? "site.webmanifest обновлён"
            : "site.webmanifest актуален",
    );
}

main().catch((err) => {
    console.error("Ошибка генерации иконок:", err.message);
    process.exit(1);
});
