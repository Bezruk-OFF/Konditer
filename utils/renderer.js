const ejs = require("ejs");
const fs = require("fs").promises;
const fsSync = require("fs");
const path = require("path");
const { renderSocialIcon } = require("./socialIcons");
const { syncWebManifest } = require("./iconGenerator");

/**
 * Возвращает версию иконок для cache-busting по mtime favicon.svg.
 * @returns {string}
 */
function getIconVersion() {
	try {
		const faviconPath = path.join(__dirname, "..", "public", "favicon.svg");
		const stat = fsSync.statSync(faviconPath);
		return String(Math.floor(stat.mtimeMs));
	} catch {
		return String(Date.now());
	}
}

/**
 * Рендерит главную страницу из шаблона
 * @param {Object} data - Данные для рендеринга
 * @returns {Promise<void>}
 */
async function renderIndex(data) {
	const {
		settings,
		hero,
		catalog,
		catalogTitle,
		promo,
		promoTitle,
		portfolio,
		portfolioTitle,
		faq,
		faqTitle,
		reviews,
		reviewsTitle,
		reviewsVisible,
		about,
		aboutTitle,
		sections,
	} = data;

	// Генерация meta-тегов
	const metaTitle = `${settings.siteName} — Домашняя кондитерская`;
	const metaDescription =
		hero.subtitle || settings.about?.text?.substring(0, 160) || "";

	const templateData = {
		settings,
		iconVersion: getIconVersion(),
		hero,
		catalog,
		catalogTitle,
		promo,
		promoTitle,
		portfolio,
		portfolioTitle,
		faq,
		faqTitle,
		reviews,
		reviewsTitle,
		reviewsVisible,
		about,
		aboutTitle,
		sections,
		metaTitle,
		metaDescription,
		renderSocialIcon,
	};

	const templatePath = path.join(__dirname, "..", "public", "template.html");
	const outputPath = path.join(__dirname, "..", "public", "index.html");

	const html = await ejs.renderFile(templatePath, templateData);
	await fs.writeFile(outputPath, html, "utf8");

	// Синхронизация webmanifest с настройками сайта (имя, цвета, иконки)
	await syncWebManifest(settings).catch((err) =>
		console.error("Ошибка синхронизации манифеста:", err.message),
	);
}

module.exports = { renderIndex };
