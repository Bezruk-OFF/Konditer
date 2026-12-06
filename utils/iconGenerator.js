/**
 * Генерация единой системы иконок сайта на основе логотипа.
 *
 * На базе уже установленного sharp создаётся вся матрица:
 *   public/favicon.svg
 *   public/favicon.ico                      (16 + 32, PNG-in-ICO)
 *   public/img/icons/favicon-48x48.png      (требование Google Search)
 *   public/img/icons/favicon-120x120.png    (требование Яндекс Поиска)
 *   public/apple-touch-icon.png             (180x180, сплошной фон)
 *   public/img/icons/icon-192.png
 *   public/img/icons/icon-512.png
 *   public/img/icons/icon-maskable-512.png  (Android 12+, safe zone)
 *
 * Также модуль синхронизирует public/site.webmanifest с настройками сайта.
 */

const fs = require("fs").promises;
const path = require("path");
const sharp = require("sharp");

const PUBLIC_ROOT = path.join(__dirname, "..", "public");
const ICONS_DIR = path.join(PUBLIC_ROOT, "img", "icons");

/**
 * Преобразует hex-цвет (#RGB или #RRGGBB) в объект {r,g,b}.
 * @param {string} hex
 * @returns {{r:number,g:number,b:number}}
 */
function hexToRgb(hex) {
    const fallback = { r: 255, g: 255, b: 255 };
    if (typeof hex !== "string") return fallback;
    let h = hex.trim().replace(/^#/, "");
    if (h.length === 3) {
        h = h
            .split("")
            .map((c) => c + c)
            .join("");
    }
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return fallback;
    return {
        r: parseInt(h.slice(0, 2), 16),
        g: parseInt(h.slice(2, 4), 16),
        b: parseInt(h.slice(4, 6), 16),
    };
}

/**
 * По началу содержимого определяет, является ли буфер SVG.
 * @param {Buffer|string} buf
 * @returns {boolean}
 */
function isSvgContent(buf) {
    const head = Buffer.isBuffer(buf)
        ? buf.slice(0, 1024).toString("utf8")
        : String(buf).slice(0, 1024);
    return /<svg[\s>]/i.test(head);
}

/**
 * Проверяет SVG на потенциально опасное содержимое (скрипты, обработчики).
 * @param {string} svgText
 * @returns {boolean}
 */
function isSafeSvg(svgText) {
    if (typeof svgText !== "string") return false;
    const lowered = svgText.toLowerCase();
    const forbidden = [
        /<script/i,
        /javascript:/i,
        /\bon\w+\s*=/i,
        /<foreignobject/i,
        /<iframe/i,
        /<embed/i,
        /<object/i,
    ];
    return !forbidden.some((re) => re.test(lowered));
}

/**
 * Сборка PNG-in-ICO контейнера.
 * @param {Array<{size:number, buffer:Buffer}>} images
 * @returns {Buffer}
 */
function buildIco(images) {
    const count = images.length;
    const headerSize = 6;
    const dirSize = 16 * count;
    let offset = headerSize + dirSize;
    const entries = [];

    for (const img of images) {
        const dim = img.size >= 256 ? 0 : img.size;
        const entry = Buffer.alloc(16);
        entry.writeUInt8(dim, 0);
        entry.writeUInt8(dim, 1);
        entry.writeUInt8(0, 2); // colorCount
        entry.writeUInt8(0, 3); // reserved
        entry.writeUInt16LE(1, 4); // planes
        entry.writeUInt16LE(32, 6); // bitCount
        entry.writeUInt32LE(img.buffer.length, 8);
        entry.writeUInt32LE(offset, 12);
        offset += img.buffer.length;
        entries.push(entry);
    }

    const header = Buffer.alloc(6);
    header.writeUInt16LE(0, 0);
    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(count, 4);

    return Buffer.concat([header, ...entries, ...images.map((i) => i.buffer)]);
}

/**
 * Рендерит PNG нужного размера со сплошным фоном.
 * @param {Buffer|string} input
 * @param {number} size
 * @param {string} bgColor
 * @returns {Promise<Buffer>}
 */
async function renderPng(input, size, bgColor) {
    return sharp(input, { density: 384 })
        .rotate()
        .resize(size, size, {
            fit: "contain",
            background: { ...hexToRgb(bgColor), alpha: 1 },
        })
        .flatten({ background: hexToRgb(bgColor) })
        .png()
        .toBuffer();
}

/**
 * Генерирует всю матрицу иконок.
 * @param {Buffer|string} input — буфер логотипа или путь к файлу
 * @param {Object} settings — настройки сайта (используются colorScheme/siteName)
 * @returns {Promise<string[]>} список созданных файлов (относительно public)
 */
async function generateIcons(input, settings = {}) {
    await fs.mkdir(ICONS_DIR, { recursive: true });

    const colorScheme = settings.colorScheme || {};
    const bgColor = colorScheme.bg || "#FFFFFF";

    let buffer;
    if (Buffer.isBuffer(input)) {
        buffer = input;
    } else if (typeof input === "string") {
        buffer = await fs.readFile(input);
    } else {
        throw new Error("Некорректный источник логотипа");
    }

    let svgText = null;
    if (isSvgContent(buffer)) {
        svgText = buffer.toString("utf8");
        if (!isSafeSvg(svgText)) {
            throw new Error("SVG содержит небезопасное содержимое");
        }
    }

    const created = [];

    // favicon.svg — вектор для современных браузеров
    if (svgText) {
        await fs.writeFile(path.join(PUBLIC_ROOT, "favicon.svg"), svgText, "utf8");
    } else {
        const png512 = await renderPng(buffer, 512, bgColor);
        const svg =
            `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" ` +
            `viewBox="0 0 512 512"><image width="512" height="512" ` +
            `href="data:image/png;base64,${png512.toString("base64")}"/></svg>`;
        await fs.writeFile(path.join(PUBLIC_ROOT, "favicon.svg"), svg, "utf8");
    }
    created.push("favicon.svg");

    // PNG-матрица
    const pngTargets = [
        { file: path.join(ICONS_DIR, "favicon-48x48.png"), size: 48 },
        { file: path.join(ICONS_DIR, "favicon-120x120.png"), size: 120 },
        { file: path.join(PUBLIC_ROOT, "apple-touch-icon.png"), size: 180 },
        { file: path.join(ICONS_DIR, "icon-192.png"), size: 192 },
        { file: path.join(ICONS_DIR, "icon-512.png"), size: 512 },
    ];
    for (const target of pngTargets) {
        const png = await renderPng(buffer, target.size, bgColor);
        await fs.writeFile(target.file, png);
        created.push(path.relative(PUBLIC_ROOT, target.file).split(path.sep).join("/"));
    }

    // Maskable-иконка (safe zone ~80%) на сплошном фоне
    const safeSize = Math.round(512 * 0.8);
    const inner = await sharp(buffer, { density: 384 })
        .rotate()
        .resize(safeSize, safeSize, {
            fit: "contain",
            background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .png()
        .toBuffer();
    const maskable = await sharp({
        create: {
            width: 512,
            height: 512,
            channels: 4,
            background: { ...hexToRgb(bgColor), alpha: 1 },
        },
    })
        .composite([{ input: inner, gravity: "center" }])
        .png()
        .toBuffer();
    await fs.writeFile(path.join(ICONS_DIR, "icon-maskable-512.png"), maskable);
    created.push("img/icons/icon-maskable-512.png");

    // favicon.ico (16 + 32)
    const ico16 = await renderPng(buffer, 16, bgColor);
    const ico32 = await renderPng(buffer, 32, bgColor);
    const ico = buildIco([
        { size: 16, buffer: ico16 },
        { size: 32, buffer: ico32 },
    ]);
    await fs.writeFile(path.join(PUBLIC_ROOT, "favicon.ico"), ico);
    created.push("favicon.ico");

    return created;
}

/**
 * Синхронизирует public/site.webmanifest с настройками сайта.
 * @param {Object} settings — настройки сайта (siteName, colorScheme)
 * @returns {Promise<boolean>} true, если файл был обновлён
 */
async function syncWebManifest(settings = {}) {
    const manifestPath = path.join(PUBLIC_ROOT, "site.webmanifest");
    const siteName = (settings.siteName || "Кондитер").trim() || "Кондитер";
    const colorScheme = settings.colorScheme || {};

    const manifest = {
        name: siteName,
        short_name: siteName,
        start_url: "/",
        display: "standalone",
        background_color: colorScheme.bg || "#FFF8F5",
        theme_color: colorScheme.primary || "#E8A87C",
        icons: [
            {
                src: "/img/icons/icon-192.png",
                sizes: "192x192",
                type: "image/png",
                purpose: "any",
            },
            {
                src: "/img/icons/icon-512.png",
                sizes: "512x512",
                type: "image/png",
                purpose: "any",
            },
            {
                src: "/img/icons/icon-maskable-512.png",
                sizes: "512x512",
                type: "image/png",
                purpose: "maskable",
            },
        ],
    };

    const json = JSON.stringify(manifest, null, 2) + "\n";

    let current = null;
    try {
        current = await fs.readFile(manifestPath, "utf8");
    } catch {
        // файла ещё нет — создадим
    }

    if (current !== json) {
        await fs.writeFile(manifestPath, json, "utf8");
        return true;
    }
    return false;
}

module.exports = {
    generateIcons,
    syncWebManifest,
    isSafeSvg,
    isSvgContent,
    hexToRgb,
    ICONS_DIR,
    PUBLIC_ROOT,
};
