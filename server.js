const express = require("express");
const multer = require("multer");
const sharp = require("sharp");
const QRCode = require("qrcode");
const cookieParser = require("cookie-parser");
const cron = require("node-cron");
const archiver = require("archiver");
const ejs = require("ejs");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const config = require("./config");
const { convertToWebP } = require("./utils/imageConverter");
const { renderIndex } = require("./utils/renderer");
const { slugify, syncDessertSlugs } = require("./utils/slugify");
const {
	listBackups,
	reconcileBackupRecords,
	isSafeBackupName,
} = require("./utils/backup");

const app = express();

// ============ MIDDLEWARE ============
app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static("public"));

// Функция проверки бота
function isBot(req) {
	const ua = (req.headers["user-agent"] || "").toLowerCase();
	return /bot|crawler|spider|google|yandex|bing|mail|slurp|duckduck/i.test(ua);
}

// ============ УТИЛИТЫ ============
const DATA_PATH = path.join(__dirname, config.paths.data, "database.json");
const PUBLIC_ROOT = path.resolve(__dirname, config.paths.public);

const DEFAULT_COLOR_PRESETS = [
	{
		name: "Карамельное пралине",
		colors: {
			primary: "#C86D44",
			primaryHover: "#B05A34",
			bg: "#FFF8F3",
			text: "#2C1E18",
			cardBg: "#FFFFFF",
		},
	},
	{
		name: "Малиновый велюр",
		colors: {
			primary: "#C93B63",
			primaryHover: "#AD2E52",
			bg: "#FDF6F8",
			text: "#2B1922",
			cardBg: "#FFFFFF",
		},
	},
	{
		name: "Фисташковый ганаш",
		colors: {
			primary: "#4A7C59",
			primaryHover: "#3B6648",
			bg: "#F4F8F4",
			text: "#1E2B22",
			cardBg: "#FFFFFF",
		},
	},
	{
		name: "Черничный мусс",
		colors: {
			primary: "#5B4B8A",
			primaryHover: "#493B73",
			bg: "#F6F5FA",
			text: "#211D30",
			cardBg: "#FFFFFF",
		},
	},
	{
		name: "Вишнёвый трюфель",
		colors: {
			primary: "#9E2A3B",
			primaryHover: "#82202F",
			bg: "#FAF5F2",
			text: "#241718",
			cardBg: "#FFFDFB",
		},
	},
	{
		name: "Медовый цитрус",
		colors: {
			primary: "#C97A1E",
			primaryHover: "#AD6615",
			bg: "#FFFBF2",
			text: "#2B2114",
			cardBg: "#FFFFFF",
		},
	},
	{
		name: "Морская соль и эспрессо",
		colors: {
			primary: "#2E6F73",
			primaryHover: "#23585B",
			bg: "#F4F7F7",
			text: "#1C2526",
			cardBg: "#FFFFFF",
		},
	},
];

function ensureColorPresets(db) {
	if (!db.settings) db.settings = {};
	const current = db.settings.colorPresets;
	if (!Array.isArray(current) || current.length === 0) {
		db.settings.colorPresets = DEFAULT_COLOR_PRESETS.map((p) => ({
			name: p.name,
			colors: { ...p.colors },
		}));
		return true;
	}
	return false;
}

// Читать базу данных
function readDB() {
	const db = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
	ensureColorPresets(db);
	return db;
}

// Сохранить базу данных
function saveDB(data) {
	fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2), "utf8");
}

// Безопасное удаление файла (не вызывает ошибку если файла нет)
function safeDeleteFile(relativePath) {
	if (!relativePath) return;
	const normalizedPath = String(relativePath).replace(/\\/g, "/");
	if (
		!normalizedPath.startsWith("/img/uploads/") &&
		!normalizedPath.startsWith("/img/qr/")
	) {
		throw new Error("Недопустимый путь к загружаемому файлу");
	}
	const fullPath = path.resolve(PUBLIC_ROOT, `.${normalizedPath}`);
	if (
		fullPath === PUBLIC_ROOT ||
		!fullPath.startsWith(`${PUBLIC_ROOT}${path.sep}`)
	) {
		throw new Error("Недопустимый путь к загружаемому файлу");
	}
	try {
		fs.unlinkSync(fullPath);
	} catch (err) {
		if (err.code !== "ENOENT") throw err;
	}
}

// Получить абсолютный путь из относительного
function getFullPath(relativePath) {
	return path.join(__dirname, "public", relativePath);
}

// Проверка авторизации
function checkAuth(req) {
	return req.cookies && req.cookies.admin_session === "authenticated";
}

// Создание папок при запуске
function ensureDirs() {
	const dirs = [
		config.paths.data,
		config.paths.uploads,
		path.join(config.paths.uploads, "desserts"),
		path.join(config.paths.uploads, "portfolio"),
		path.join(config.paths.uploads, "reviews"),
		path.join(config.paths.uploads, "about"),
		path.join(config.paths.uploads, "promo"),
		path.join(config.paths.uploads, "logo"),
		config.paths.qr,
		config.paths.backups,
		"public/admin",
	];
	dirs.forEach((dir) => {
		const fullPath = path.join(__dirname, dir);
		if (!fs.existsSync(fullPath)) {
			fs.mkdirSync(fullPath, { recursive: true });
		}
	});
}

ensureDirs();

// ============ AUTH ============
// POST /api/login
app.post("/api/login", (req, res) => {
	const { password } = req.body;
	if (password === config.adminPassword) {
		res.cookie("admin_session", "authenticated", {
			httpOnly: true,
			maxAge: 24 * 60 * 60 * 1000,
		});
		res.json({ success: true });
	} else {
		res.status(401).json({ success: false, error: "Неверный пароль" });
	}
});

// POST /api/logout
app.post("/api/logout", (req, res) => {
	res.clearCookie("admin_session");
	res.json({ success: true });
});

// GET /api/check-auth
app.get("/api/check-auth", (req, res) => {
	res.json({ authenticated: checkAuth(req) });
});

// ============ PUBLIC DATA ============
// GET /api/data
app.get("/api/data", (req, res) => {
	const db = readDB();

	// Фильтрация архивных элементов
	const data = {
		...db,
		catalog: db.catalog.map((cat) => ({
			...cat,
			desserts: cat.desserts.filter((d) => !d.isArchived),
		})),
		portfolio: {
			...db.portfolio,
			categories: db.portfolio.categories
				.filter((c) => c.isVisible !== false && !c.isArchived)
				.sort((a, b) => a.order - b.order),
		},
		isPreview: false,
	};

	res.json(data);
});

// ============ ADMIN DATA ============
// GET /api/admin/data
app.get("/api/admin/data", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}
	res.json(readDB());
});

// ============ ADMIN UPDATE ENDPOINTS ============
// Generic update handler
function createUpdateHandler(key) {
	return (req, res) => {
		if (!checkAuth(req)) {
			return res.status(401).json({ error: "Не авторизован" });
		}
		const db = readDB();
		db[key] = req.body;
		saveDB(db);
		renderIndex(db)
			.then(() => {
				res.json({ success: true, [key]: db[key] });
			})
			.catch((err) => {
				res.status(500).json({ error: err.message });
			});
	};
}

app.put("/api/admin/settings", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}
	const db = readDB();
	const preservedPresets =
		Array.isArray(req.body?.colorPresets) && req.body.colorPresets.length > 0
			? req.body.colorPresets
			: db.settings?.colorPresets || DEFAULT_COLOR_PRESETS;
	db.settings = {
		...req.body,
		colorPresets: preservedPresets,
	};
	saveDB(db);
	renderIndex(db)
		.then(() => {
			res.json({ success: true, settings: db.settings });
		})
		.catch((err) => {
			res.status(500).json({ error: err.message });
		});
});
app.put("/api/admin/hero", createUpdateHandler("hero"));
app.put("/api/admin/about", createUpdateHandler("about"));

app.put("/api/admin/about-settings", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}
	const db = readDB();
	db.aboutTitle = req.body.aboutTitle || "Обо мне";
	saveDB(db);
	renderIndex(db).then(() => {
		res.json({ success: true, aboutTitle: db.aboutTitle });
	});
});

// Unified section titles API
app.put("/api/admin/section-titles", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}
	const db = readDB();
	const {
		catalogTitle,
		promoTitle,
		portfolioTitle,
		faqTitle,
		reviewsTitle,
		aboutTitle,
	} = req.body;

	if (catalogTitle !== undefined) db.catalogTitle = catalogTitle;
	if (promoTitle !== undefined) db.promoTitle = promoTitle;
	if (portfolioTitle !== undefined) {
		db.portfolioTitle = portfolioTitle;
		if (db.portfolio) db.portfolio.title = portfolioTitle;
	}
	if (faqTitle !== undefined) db.faqTitle = faqTitle;
	if (reviewsTitle !== undefined) db.reviewsTitle = reviewsTitle;
	if (aboutTitle !== undefined) db.aboutTitle = aboutTitle;

	saveDB(db);
	renderIndex(db).then(() => {
		res.json({ success: true });
	});
});

app.put("/api/admin/promo", createUpdateHandler("promo"));

app.post("/api/promo/reorder", async (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}

	try {
		const orderedImages = req.body?.orderedImages;
		if (!Array.isArray(orderedImages) || orderedImages.some((image) => typeof image !== "string")) {
			return res.status(400).json({ error: "Некорректный порядок фотографий" });
		}

		const db = readDB();
		const currentImages = db.promo?.images || [];
		if (orderedImages.length !== currentImages.length ||
			new Set(orderedImages).size !== currentImages.length ||
			currentImages.some((image) => !orderedImages.includes(image))) {
			return res.status(400).json({ error: "Список фотографий изменился; обновите страницу" });
		}

		db.promo.images = orderedImages;
		saveDB(db);
		await renderIndex(db);
		res.json({ success: true, images: orderedImages });
	} catch (err) {
		res.status(500).json({ error: err.message });
	}
});

app.delete("/api/admin/promo/images/:index", async (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}

	const index = Number.parseInt(req.params.index, 10);
	if (!Number.isInteger(index) || index < 0) {
		return res.status(400).json({ error: "Некорректный индекс фотографии" });
	}

	try {
		const db = readDB();
		const images = db.promo?.images || [];
		if (index >= images.length) {
			return res.status(404).json({ error: "Фотография не найдена" });
		}

		const [photo] = images.splice(index, 1);
		if (photo) safeDeleteFile(photo);
		db.promo.images = images;
		saveDB(db);
		await renderIndex(db);
		res.json({ success: true, images });
	} catch (err) {
		res.status(500).json({ error: err.message });
	}
});

app.put("/api/admin/faq", createUpdateHandler("faq"));

app.put("/api/admin/faq-settings", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}
	const db = readDB();
	db.faqTitle = req.body.faqTitle || "Частые вопросы";
	saveDB(db);
	renderIndex(db).then(() => {
		res.json({ success: true, faqTitle: db.faqTitle });
	});
});

app.put("/api/admin/reviews", createUpdateHandler("reviews"));

app.put("/api/admin/reviews-settings", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}
	const db = readDB();
	db.reviewsTitle = req.body.reviewsTitle || "Отзывы";
	db.reviewsVisible = req.body.reviewsVisible !== false;
	saveDB(db);
	renderIndex(db).then(() => {
		res.json({
			success: true,
			reviewsTitle: db.reviewsTitle,
			reviewsVisible: db.reviewsVisible,
		});
	});
});

app.put("/api/admin/catalog", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}
	const db = readDB();
	db.catalog = req.body;
	// Серверный slugify — источник истины: уникальные slug + история старых
	syncDessertSlugs(db.catalog);
	saveDB(db);
	renderIndex(db)
		.then(() => res.json({ success: true, catalog: db.catalog }))
		.catch((err) => res.status(500).json({ error: err.message }));
});
app.put("/api/admin/portfolio", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}
	const db = readDB();
	db.portfolio = req.body;
	// Синхронизируем portfolioTitle с portfolio.title
	if (db.portfolio && db.portfolio.title) {
		db.portfolioTitle = db.portfolio.title;
	}
	saveDB(db);
	renderIndex(db)
		.then(() => {
			res.json({ success: true, portfolio: db.portfolio });
		})
		.catch((err) => {
			res.status(500).json({ error: err.message });
		});
});
app.put("/api/admin/sections", createUpdateHandler("sections"));

app.put("/api/admin/color-preset", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}
	const db = readDB();
	const { presetName, colors } = req.body;
	const presets = db.settings?.colorPresets || DEFAULT_COLOR_PRESETS;

	if (presetName) {
		const preset = presets.find((p) => p.name === presetName);
		if (preset) {
			db.settings.colorScheme = { ...preset.colors };
		}
	} else if (colors) {
		db.settings.colorScheme = { ...colors };
	}

	saveDB(db);
	renderIndex(db)
		.then(() => {
			res.json({ success: true, colorScheme: db.settings.colorScheme });
		})
		.catch((err) => {
			res.status(500).json({ error: err.message });
		});
});

// ============ UPLOADS ============
const upload = multer({
	storage: multer.memoryStorage(),
	limits: { fileSize: config.uploadLimits.fileSize },
});

const validFolders = [
	"desserts",
	"portfolio",
	"reviews",
	"about",
	"promo",
	"logo",
];

// POST /api/admin/upload
app.post("/api/admin/upload", upload.single("file"), async (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}

	const folder = req.body.folder;
	if (!validFolders.includes(folder)) {
		return res.status(400).json({ error: "Неверная папка" });
	}

	if (!req.file) {
		return res.status(400).json({ error: "Файл не загружен" });
	}

	// Проверяем и удаляем старый файл если есть
	const oldPath = req.body.oldPath;
	if (oldPath) {
		safeDeleteFile(oldPath);
	}

	const filename = `${Date.now()}-${Math.random().toString(36).slice(2)}.webp`;
	const outputPath = path.join(
		__dirname,
		config.paths.uploads,
		folder,
		filename,
	);

	try {
		await sharp(req.file.buffer)
			.resize(2000, null, { withoutEnlargement: true, fit: "inside" })
			.webp({ quality: 85, effort: 4 })
			.toFile(outputPath);

		res.json({ url: `/img/uploads/${folder}/${filename}` });
	} catch (err) {
		res.status(500).json({ error: err.message });
	}
});

// POST /api/admin/upload-qr
app.post("/api/admin/upload-qr", upload.single("file"), async (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}

	const type = req.body.type;
	if (!type || !["telegram", "max"].includes(type)) {
		return res.status(400).json({ error: "Неверный тип QR" });
	}

	if (!req.file) {
		return res.status(400).json({ error: "Файл не загружен" });
	}

	const ext =
		path.extname(req.file.originalname).toLowerCase() === ".png"
			? ".png"
			: ".webp";
	const filename = `${type}-qr${ext}`;
	const outputPath = path.join(__dirname, config.paths.qr, filename);

	try {
		if (ext === ".png") {
			fs.writeFileSync(outputPath, req.file.buffer);
		} else {
			await sharp(req.file.buffer)
				.resize(500, 500, { fit: "inside" })
				.webp({ quality: 90 })
				.toFile(outputPath);
		}

		res.json({ url: `/img/qr/${filename}` });
	} catch (err) {
		res.status(500).json({ error: err.message });
	}
});

// ============ DELETE ENDPOINTS ============
// DELETE /api/admin/file
app.delete("/api/admin/file", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}

	const { path: filePath } = req.body;
	if (!filePath) {
		return res.status(400).json({ error: "Путь не указан" });
	}

	const fullPath = path.join(__dirname, "public", filePath);
	if (fs.existsSync(fullPath)) {
		fs.unlinkSync(fullPath);
	}

	// Удалить ссылки из базы
	const db = readDB();
	const removeRefs = (obj, prefix = "") => {
		if (typeof obj !== "object" || obj === null) return;
		for (const key of Object.keys(obj)) {
			const value = obj[key];
			if (typeof value === "string" && value.includes(filePath)) {
				obj[key] = "";
			} else if (Array.isArray(value)) {
				value.forEach((item) => removeRefs(item, `${prefix}.${key}`));
			} else if (typeof value === "object") {
				removeRefs(value, `${prefix}.${key}`);
			}
		}
	};
	removeRefs(db);
	saveDB(db);
	renderIndex(db).then(() => {
		res.json({ success: true });
	});
});

// DELETE /api/admin/desserts/:id
app.delete("/api/admin/desserts/:id", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}

	const db = readDB();
	const dessertId = req.params.id;

	// Найти и удалить фото
	db.catalog.forEach((cat) => {
		const dessert = cat.desserts.find((d) => d.id === dessertId);
		if (dessert) {
			[dessert.image, ...dessert.photos].forEach((img) => {
				if (img) {
					const fullPath = path.join(__dirname, "public", img);
					if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
				}
			});
		}
		cat.desserts = cat.desserts.filter((d) => d.id !== dessertId);
	});

	saveDB(db);
	renderIndex(db).then(() => {
		res.json({ success: true });
	});
});

// DELETE /api/admin/desserts/:id/photos/:photoIndex
app.delete("/api/admin/desserts/:id/photos/:photoIndex", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}

	const db = readDB();
	const dessertId = req.params.id;
	const photoIndex = parseInt(req.params.photoIndex);

	db.catalog.forEach((cat) => {
		const dessert = cat.desserts.find((d) => d.id === dessertId);
		if (dessert && dessert.photos[photoIndex]) {
			const fullPath = path.join(
				__dirname,
				"public",
				dessert.photos[photoIndex],
			);
			if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
			dessert.photos.splice(photoIndex, 1);
		}
	});

	saveDB(db);
	renderIndex(db).then(() => {
		res.json({ success: true });
	});
});

// DELETE /api/admin/portfolio/:catId
app.delete("/api/admin/portfolio/:catId", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}

	const db = readDB();
	const catId = req.params.catId;

	db.portfolio.categories = db.portfolio.categories.filter(
		(c) => c.id !== catId,
	);

	saveDB(db);
	renderIndex(db).then(() => {
		res.json({ success: true });
	});
});

// DELETE /api/admin/reviews/:id
app.delete("/api/admin/reviews/:id", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}

	const db = readDB();
	db.reviews = db.reviews.filter((r) => r.id !== req.params.id);

	saveDB(db);
	renderIndex(db).then(() => {
		res.json({ success: true });
	});
});

// DELETE /api/settings/logo-image
app.delete("/api/settings/logo-image", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}

	const db = readDB();
	if (db.settings.logoImage) {
		safeDeleteFile(db.settings.logoImage);
		db.settings.logoImage = "";
	}

	saveDB(db);
	renderIndex(db).then(() => {
		res.json({ success: true });
	});
});

// DELETE /api/settings/about-photo
app.delete("/api/settings/about-photo", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}

	const db = readDB();
	if (db.about.photo) {
		safeDeleteFile(db.about.photo);
		db.about.photo = "";
	}

	saveDB(db);
	renderIndex(db).then(() => {
		res.json({ success: true });
	});
});

// DELETE /api/admin/hero-background
app.delete("/api/admin/hero-background", async (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}

	try {
		const db = readDB();
		if (db.hero?.backgroundImage) {
			safeDeleteFile(db.hero.backgroundImage);
			db.hero.backgroundImage = "";
		}

		saveDB(db);
		await renderIndex(db);
		res.json({ success: true });
	} catch (err) {
		res.status(500).json({ error: err.message });
	}
});

// DELETE /api/admin/settings/qr/:type
app.delete("/api/admin/settings/qr/:type", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}

	const db = readDB();
	const type = req.params.type;

	// Удаляем QR файл
	safeDeleteFile(`/img/qr/${type}-qr.webp`);
	safeDeleteFile(`/img/qr/${type}-qr.png`);

	// Удаляем ссылки из социальных сетей
	if (db.settings.socialLinks && db.settings.socialLinks[type]) {
		db.settings.socialLinks[type] = "";
	}

	saveDB(db);
	renderIndex(db).then(() => {
		res.json({ success: true });
	});
});

// ============ REORDER & BULK ============
// POST /api/desserts/reorder
app.post("/api/desserts/reorder", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}

	const db = readDB();
	const { categoryId, orderedIds } = req.body;

	db.catalog.forEach((cat) => {
		if (cat.id === categoryId) {
			orderedIds.forEach((id, index) => {
				const dessert = cat.desserts.find((d) => d.id === id);
				if (dessert) dessert.order = index;
			});
		}
	});

	saveDB(db);
	renderIndex(db).then(() => {
		res.json({ success: true });
	});
});

// POST /api/desserts/bulk-update
app.post("/api/desserts/bulk-update", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}

	const db = readDB();
	const { ids, action } = req.body;

	db.catalog.forEach((cat) => {
		cat.desserts.forEach((dessert) => {
			if (ids.includes(dessert.id)) {
				switch (action) {
					case "archive":
						dessert.isArchived = true;
						break;
					case "unarchive":
						dessert.isArchived = false;
						break;
					case "hide":
						dessert.isAvailable = false;
						break;
					case "show":
						dessert.isAvailable = true;
						break;
				}
			}
		});
	});

	saveDB(db);
	renderIndex(db).then(() => {
		res.json({ success: true });
	});
});

// POST /api/portfolio/categories/reorder
app.post("/api/portfolio/categories/reorder", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}

	const db = readDB();
	const { orderedIds } = req.body;

	orderedIds.forEach((id, index) => {
		const cat = db.portfolio.categories.find((c) => c.id === id);
		if (cat) cat.order = index;
	});

	saveDB(db);
	renderIndex(db).then(() => {
		res.json({ success: true });
	});
});

// ============ СБОР СОБЫТИЙ (data/analytics.json) ============
const ANALYTICS_PATH = path.join(__dirname, config.paths.data, "analytics.json");
const ANALYTICS_TYPES = new Set([
	"visit", "catalog_view", "dessert_open", "order_click", "contact_click",
	"portfolio_open", "faq_open", "promo_click", "reviews_view",
]);

function detectDevice(ua = "") {
	if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
	if (/Android/i.test(ua)) return "android";
	if (/Mobile|Opera Mini|IEMobile/i.test(ua)) return "mobile";
	return "desktop";
}

function cleanStr(v, max = 200) {
	return typeof v === "string" || typeof v === "number" ? String(v).slice(0, max) : undefined;
}

function readAnalytics() {
	try {
		const arr = JSON.parse(fs.readFileSync(ANALYTICS_PATH, "utf8"));
		return Array.isArray(arr) ? arr : [];
	} catch {
		return [];
	}
}

// POST /api/analytics/events — одно событие или массив (досылка из очереди)
app.post("/api/analytics/events", (req, res) => {
	const referer = (req.headers.referer || "").replace(/^https?:\/\/[^/]+/, "");
	if (/^\/admin(\/|\?|#|$)/.test(referer)) {
		return res.json({ success: true, skipped: true });
	}
	if (isBot(req)) return res.json({ success: true, skipped: true });

	const list = Array.isArray(req.body) ? req.body : [req.body];
	const device = detectDevice(req.headers["user-agent"]);
	const accepted = [];
	for (const e of list.slice(0, 200)) {
		if (!e || !ANALYTICS_TYPES.has(e.type)) continue;
		const ev = { type: e.type, visitId: cleanStr(e.visitId, 64), ts: Number(e.ts) || Date.now() };
		for (const k of ["id", "label", "kind", "network"]) {
			const v = cleanStr(e[k]);
			if (v !== undefined) ev[k] = v;
		}
		if (e.type === "visit") ev.device = device;
		accepted.push(ev);
	}
	if (accepted.length) {
		const all = readAnalytics();
		all.push(...accepted);
		fs.writeFileSync(ANALYTICS_PATH, JSON.stringify(all, null, 2), "utf8");
	}
	res.json({ success: true, saved: accepted.length });
});

// ============ ANALYTICS ============
// Helper: get today
function getToday() {
	return new Date().toISOString().split("T")[0];
}

// POST /api/stats/dessert/:id/view
app.post("/api/stats/dessert/:id/view", (req, res) => {
	if (isBot(req)) return res.json({});

	const db = readDB();
	const id = req.params.id;

	if (!db.stats.desserts[id]) {
		db.stats.desserts[id] = { views: 0, dailyViews: {} };
	}
	db.stats.desserts[id].views++;
	db.stats.desserts[id].dailyViews[getToday()] =
		(db.stats.desserts[id].dailyViews[getToday()] || 0) + 1;

	saveDB(db);
	res.json({});
});

// POST /api/stats/click
app.post("/api/stats/click", (req, res) => {
	if (isBot(req)) return res.json({});

	const db = readDB();
	const { type, target } = req.body;
	const today = getToday();

	if (type === "chat" && target) {
		db.stats.clicks.chat.total[target]++;
		db.stats.clicks.chat.daily[today] = db.stats.clicks.chat.daily[today] || {};
		db.stats.clicks.chat.daily[today][target] =
			(db.stats.clicks.chat.daily[today][target] || 0) + 1;
	} else if (type === "channel" && target) {
		db.stats.clicks.channel.total[target]++;
		db.stats.clicks.channel.daily[today] =
			db.stats.clicks.channel.daily[today] || {};
		db.stats.clicks.channel.daily[today][target] =
			(db.stats.clicks.channel.daily[today][target] || 0) + 1;
	} else if (type === "phone" && target) {
		db.stats.clicks.phone.total[target]++;
		db.stats.clicks.phone.daily[today] =
			db.stats.clicks.phone.daily[today] || {};
		db.stats.clicks.phone.daily[today][target] =
			(db.stats.clicks.phone.daily[today][target] || 0) + 1;
	}

	saveDB(db);
	res.json({});
});

// POST /api/stats/portfolio/:id/view
app.post("/api/stats/portfolio/:id/view", (req, res) => {
	if (isBot(req)) return res.json({});

	const db = readDB();
	const today = getToday();

	db.stats.portfolioViews.total++;
	db.stats.portfolioViews.daily[today] =
		(db.stats.portfolioViews.daily[today] || 0) + 1;

	saveDB(db);
	res.json({});
});

// POST /api/stats/reviews/view
app.post("/api/stats/reviews/view", (req, res) => {
	if (isBot(req)) return res.json({});

	const db = readDB();
	const today = getToday();

	db.stats.reviewsViews.total++;
	db.stats.reviewsViews.daily[today] =
		(db.stats.reviewsViews.daily[today] || 0) + 1;

	saveDB(db);
	res.json({});
});

// POST /api/stats/catalog-view
app.post("/api/stats/catalog-view", (req, res) => {
	if (isBot(req)) return res.json({});

	const db = readDB();
	const today = getToday();

	db.stats.funnel.catalogViews.total++;
	db.stats.funnel.catalogViews.daily[today] =
		(db.stats.funnel.catalogViews.daily[today] || 0) + 1;

	saveDB(db);
	res.json({});
});

// POST /api/stats/order-click
app.post("/api/stats/order-click", (req, res) => {
	if (isBot(req)) return res.json({});

	const db = readDB();
	const today = getToday();

	db.stats.funnel.orderClicks.total++;
	db.stats.funnel.orderClicks.daily[today] =
		(db.stats.funnel.orderClicks.daily[today] || 0) + 1;

	saveDB(db);
	res.json({});
});

// POST /api/stats/promo-click
app.post("/api/stats/promo-click", (req, res) => {
	if (isBot(req)) return res.json({});

	const db = readDB();
	const today = getToday();

	db.stats.promoClicks.total++;
	db.stats.promoClicks.daily[today] =
		(db.stats.promoClicks.daily[today] || 0) + 1;

	saveDB(db);
	res.json({});
});

// POST /api/stats/faq-click
app.post("/api/stats/faq-click", (req, res) => {
	if (isBot(req)) return res.json({});

	const db = readDB();
	const { questionId } = req.body;
	const today = getToday();

	if (questionId) {
		db.stats.faqClicks.items[questionId] =
			(db.stats.faqClicks.items[questionId] || 0) + 1;
		db.stats.faqClicks.daily[today] = db.stats.faqClicks.daily[today] || {};
		db.stats.faqClicks.daily[today][questionId] =
			(db.stats.faqClicks.daily[today][questionId] || 0) + 1;
	}

	saveDB(db);
	res.json({});
});

// POST /api/stats/quality-visit
app.post("/api/stats/quality-visit", (req, res) => {
	const db = readDB();
	const ua = (req.headers["user-agent"] || "").toLowerCase();
	const today = getToday();

	let device = "desktop";
	if (/iphone|ipad|android/.test(ua)) {
		device = /iphone|ipad/.test(ua) ? "ios" : "android";
	}

	db.visits.byDay[today] = db.visits.byDay[today] || {};
	db.visits.byDay[today][device] = (db.visits.byDay[today][device] || 0) + 1;

	const referer = req.body.referer || "direct";
	db.visits.byReferer[referer] = (db.visits.byReferer[referer] || 0) + 1;

	// Calculate mobile percentage
	const total = Object.values(db.visits.byDay[today]).reduce(
		(a, b) => a + b,
		0,
	);
	const mobile =
		(db.visits.byDay[today].ios || 0) + (db.visits.byDay[today].android || 0);
	db.visits.mobilePercentage =
		total > 0 ? Math.round((mobile / total) * 100) : 0;

	saveDB(db);
	res.json({});
});

// GET /api/admin/stats
app.get("/api/admin/stats", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}

	const db = readDB();
	res.json({ stats: db.stats, visits: db.visits });
});

// Какие блоки админки используют событие. Событие может входить в несколько блоков
// (например, visit — в «Посещаемость» и «Воронку»), поэтому у события есть список blocks.
function defaultBlocks(e) {
	switch (e.type) {
		case "visit": return ["visits", "funnel"];
		case "catalog_view":
		case "order_click": return ["funnel"];
		case "dessert_open": return ["funnel", "desserts"];
		case "contact_click":
			return e.kind === "chat" ? ["chats"] : e.kind === "channel" ? ["channels"] : [];
		case "portfolio_open": return ["portfolio"];
		case "faq_open": return ["faq"];
		case "reviews_view": return ["reviews"];
		case "promo_click": return ["promo"];
		default: return [];
	}
}
const eventBlocks = (e) => (Array.isArray(e.blocks) ? e.blocks : defaultBlocks(e));
const ANALYTICS_BLOCKS = ["visits", "funnel", "chats", "channels", "desserts", "portfolio", "faq", "reviews", "promo"];

// GET /api/admin/analytics-events — события + актуальные названия (десерты, портфолио, FAQ)
app.get("/api/admin/analytics-events", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}
	const db = readDB();
	const names = { desserts: {}, portfolio: {}, faq: {} };
	(db.catalog || []).forEach((c) => (c.desserts || []).forEach((d) => { names.desserts[d.id] = d.name; }));
	((db.portfolio && db.portfolio.categories) || []).forEach((c) => { names.portfolio[c.id] = c.name; });
	(db.faq || []).forEach((f) => { names.faq[f.id] = f.question; });
	res.json({ events: readAnalytics().map((e) => ({ ...e, blocks: eventBlocks(e) })), names });
});

// POST /api/admin/analytics-delete { block, from?, to? } — физическое удаление статистики блока за период.
// from/to — мс, to не включается. Без from/to — за всё время.
// Событие, которое нужно ещё и другому блоку, остаётся в файле, но перестаёт относиться к удаляемому блоку.
app.post("/api/admin/analytics-delete", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}
	const { block } = req.body || {};
	if (!ANALYTICS_BLOCKS.includes(block)) {
		return res.status(400).json({ error: "Неизвестный блок статистики" });
	}
	const from = req.body.from == null ? -Infinity : Number(req.body.from);
	const to = req.body.to == null ? Infinity : Number(req.body.to);
	if (Number.isNaN(from) || Number.isNaN(to)) {
		return res.status(400).json({ error: "Некорректный период" });
	}
	try {
		let removed = 0;
		const kept = [];
		for (const e of readAnalytics()) {
			const blocks = eventBlocks(e);
			if (!blocks.includes(block) || !(e.ts >= from && e.ts < to)) {
				kept.push(e);
				continue;
			}
			removed++;
			const rest = blocks.filter((b) => b !== block);
			if (rest.length) kept.push({ ...e, blocks: rest });
		}
		fs.writeFileSync(ANALYTICS_PATH, JSON.stringify(kept, null, 2), "utf8");
		res.json({ success: true, removed });
	} catch (err) {
		res.status(500).json({ error: "Не удалось удалить статистику: " + err.message });
	}
});

// Public stats endpoints
app.get("/api/stats/clicks", (req, res) => {
	const db = readDB();
	res.json(db.stats.clicks);
});

app.get("/api/stats/phone-clicks", (req, res) => {
	const db = readDB();
	res.json(db.stats.clicks.phone);
});

app.get("/api/stats/visits", (req, res) => {
	const db = readDB();
	res.json(db.visits);
});

app.get("/api/stats/desserts", (req, res) => {
	const db = readDB();
	res.json(db.stats.desserts);
});

app.get("/api/stats/portfolio", (req, res) => {
	const db = readDB();
	res.json(db.stats.portfolioViews);
});

app.get("/api/stats/reviews", (req, res) => {
	const db = readDB();
	res.json(db.stats.reviewsViews);
});

app.get("/api/stats/faq-clicks", (req, res) => {
	const db = readDB();
	res.json(db.stats.faqClicks);
});

app.get("/api/stats/promo-clicks", (req, res) => {
	const db = readDB();
	res.json(db.stats.promoClicks);
});

app.get("/api/stats/funnel", (req, res) => {
	const db = readDB();
	res.json(db.stats.funnel);
});

// GET /api/analytics/export
app.get("/api/analytics/export", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}

	const db = readDB();

	// Generate CSV
	let csv =
		"Date,Catalog Views,Order Clicks,Promo Clicks,Portfolio Views,Reviews Views\n";

	const dates = new Set([
		...Object.keys(db.stats.funnel.catalogViews.daily || {}),
		...Object.keys(db.stats.funnel.orderClicks.daily || {}),
		...Object.keys(db.stats.promoClicks.daily || {}),
		...Object.keys(db.stats.portfolioViews.daily || {}),
		...Object.keys(db.stats.reviewsViews.daily || {}),
	]);

	[...dates].sort().forEach((date) => {
		csv += `${date},`;
		csv += `${db.stats.funnel.catalogViews.daily[date] || 0},`;
		csv += `${db.stats.funnel.orderClicks.daily[date] || 0},`;
		csv += `${db.stats.promoClicks.daily[date] || 0},`;
		csv += `${db.stats.portfolioViews.daily[date] || 0},`;
		csv += `${db.stats.reviewsViews.daily[date] || 0}\n`;
	});

	res.setHeader("Content-Type", "text/csv");
	res.setHeader("Content-Disposition", "attachment; filename=analytics.csv");
	res.send(csv);
});

// POST /api/stats/reset
app.post("/api/stats/reset", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}

	const db = readDB();
	db.stats = {
		clicks: {
			chat: { total: { whatsapp: 0, telegram: 0, max: 0 }, daily: {} },
			channel: { total: { telegram: 0, max: 0 }, daily: {} },
			phone: { total: { popover: 0, footer: 0 }, daily: {} },
		},
		portfolioViews: { total: 0, daily: {} },
		reviewsViews: { total: 0, daily: {} },
		funnel: {
			catalogViews: { total: 0, daily: {} },
			orderClicks: { total: 0, daily: {} },
		},
		promoClicks: { total: 0, daily: {} },
		faqClicks: { items: {}, daily: {} },
		desserts: {},
	};
	db.visits = { byDay: {}, byReferer: {}, mobilePercentage: 0 };

	saveDB(db);
	res.json({ success: true });
});

// ============ BACKUPS ============
// GET /api/backup/list
app.get("/api/backup/list", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}

	const backupsPath = path.join(__dirname, config.paths.backups);
	// Список строится строго по фактическим ZIP на диске: «мёртвых» записей
	// о вручную удалённых архивах здесь быть не может.
	res.json(listBackups(backupsPath));
});

// Create backup function
async function createBackup() {
	const backupsPath = path.join(__dirname, config.paths.backups);
	const filename = `backup-${new Date().toISOString().split("T")[0]}-${Date.now()}.zip`;
	const outputPath = path.join(backupsPath, filename);

	return new Promise((resolve, reject) => {
		const output = fs.createWriteStream(outputPath);
		const archive = archiver("zip", { zlib: { level: 9 } });

		output.on("close", async () => {
			// Ротация: оставляем только 4 последних бэкапа
			await rotateBackups();
			resolve(filename);
		});
		archive.on("error", reject);

		archive.pipe(output);
		archive.file(DATA_PATH, { name: "database.json" });
		if (fs.existsSync(ANALYTICS_PATH)) {
			archive.file(ANALYTICS_PATH, { name: "analytics.json" });
		}
		archive.directory(path.join(__dirname, config.paths.uploads), "uploads");
		archive.directory(path.join(__dirname, config.paths.qr), "qr");
		archive.finalize();
	});
}

// Ротация бэкапов - оставляем максимум MAX_BACKUPS
const MAX_BACKUPS = 4;

async function rotateBackups() {
	const backupsPath = path.join(__dirname, config.paths.backups);
	if (!fs.existsSync(backupsPath)) return;

	const files = fs
		.readdirSync(backupsPath)
		.filter((f) => f.endsWith(".zip"))
		.map((f) => ({
			name: f,
			path: path.join(backupsPath, f),
			mtime: fs.statSync(path.join(backupsPath, f)).mtime,
		}))
		.sort((a, b) => b.mtime - a.mtime); // От новых к старым

	// Удаляем старые, если больше MAX_BACKUPS
	if (files.length > MAX_BACKUPS) {
		const toDelete = files.slice(MAX_BACKUPS);
		for (const file of toDelete) {
			try {
				fs.unlinkSync(file.path);
				console.log(`Удалён старый бэкап: ${file.name}`);
			} catch (err) {
				console.error(`Ошибка удаления бэкапа ${file.name}:`, err);
			}
		}
	}
}

// POST /api/backup/create
app.post("/api/backup/create", async (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}

	try {
		const filename = await createBackup();
		res.json({ success: true, filename });
	} catch (err) {
		res.status(500).json({ error: err.message });
	}
});

// GET /api/backup/download/:filename
app.get("/api/backup/download/:filename", (req, res) => {
	if (!checkAuth(req)) {
		return res.status(401).json({ error: "Не авторизован" });
	}

	const filename = req.params.filename;
	if (!isSafeBackupName(filename)) {
		return res.status(400).json({ error: "Недопустимое имя файла" });
	}
	const filePath = path.join(__dirname, config.paths.backups, filename);

	if (!fs.existsSync(filePath)) {
		return res.status(404).json({ error: "Файл не найден" });
	}

	res.download(filePath, filename);
});

// ============ SEO ============
// GET /robots.txt
app.get("/robots.txt", (req, res) => {
	res.type("text/plain");
	res.send("User-agent: *\nAllow: /");
});

// GET /sitemap.xml
app.get("/sitemap.xml", (req, res) => {
	const db = readDB();
	const domain = req.protocol + "://" + req.get("host");

	let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
	xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';

	// Home page
	xml += `  <url><loc>${domain}/</loc></url>\n`;
	SECTION_SLUGS.forEach((s) => {
		xml += `  <url><loc>${domain}/${s}</loc></url>\n`;
	});

	// Desserts
	db.catalog.forEach((cat) => {
		cat.desserts.forEach((dessert) => {
			if (!dessert.isArchived) {
				xml += `  <url><loc>${domain}/catalog/${dessert.slug || dessert.id}</loc></url>\n`;
			}
		});
	});

	xml += "</urlset>";

	res.type("application/xml");
	res.send(xml);
});

// ============ CATALOG ROUTE ============
const SECTION_SLUGS = ["catalog", "promo", "portfolio", "faq", "reviews", "about", "contacts"];

function sendIndex(res) {
	res.sendFile(path.join(__dirname, "public", "index.html"));
}

function send404(res) {
	res.status(404).sendFile(path.join(__dirname, "public", "404.html"));
}

// Главная страница
app.get("/", (req, res) => sendIndex(res));

// Секции: /catalog, /portfolio, /faq, /contacts ...
app.get("/:section", (req, res, next) => {
	if (!SECTION_SLUGS.includes(req.params.section)) return next();
	sendIndex(res);
});

// Десерт: /catalog/:slug (старый slug -> 301 на актуальный)
app.get("/catalog/:slug", (req, res) => {
	const slug = req.params.slug;
	const desserts = readDB().catalog.flatMap((c) => c.desserts || []);
	const available = (d) => !d.isArchived && d.isAvailable !== false;

	if (desserts.some((d) => available(d) && d.slug === slug)) return sendIndex(res);

	const moved = desserts.find(
		(d) => available(d) && Array.isArray(d.oldSlugs) && d.oldSlugs.includes(slug),
	);
	if (moved) return res.redirect(301, `/catalog/${encodeURIComponent(moved.slug)}`);

	send404(res);
});

// Категория портфолио: /portfolio/:category (slug от названия)
app.get("/portfolio/:category", (req, res) => {
	const db = readDB();
	const cats = (db.portfolio && db.portfolio.categories) || [];
	const found = cats.some(
		(c) => c.isVisible !== false && !c.isArchived && slugify(c.name || "") === req.params.category,
	);
	if (found) return sendIndex(res);
	send404(res);
});

// API misses and parser errors return JSON rather than the generic 404 text/HTML.
app.use("/api", (req, res, next) => {
	res.status(404).json({ error: "API endpoint not found" });
});
app.use("/api", (err, req, res, next) => {
	if (res.headersSent) return next(err);
	res.status(err.status || 400).json({ error: err.message || "Некорректный запрос" });
});

// 404 — последним, после статики и /api
app.use((req, res) => {
	if (req.path.startsWith("/api/") || path.extname(req.path)) {
		return res.status(404).type("text/plain").send("Not found");
	}
	send404(res);
});

// ============ CRON ============
// Еженедельный бэкап каждое воскресенье в 3:00
cron.schedule("0 3 * * 0", async () => {
	try {
		await createBackup();
		console.log("Weekly backup created");
	} catch (err) {
		console.error("Backup error:", err);
	}
});

// Каждый час (для будущих задач)
cron.schedule("0 * * * *", () => {
	// Placeholder for future tasks
});

// ============ START ============
app.listen(config.port, "0.0.0.0", () => {
	console.log(`Server running on http://localhost:${config.port}`);
	console.log(`Admin panel: http://localhost:${config.port}/admin`);

	// Initial render
	const rawDb = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
	const presetsAdded = ensureColorPresets(rawDb);
	const db = rawDb;
	if (presetsAdded) {
		saveDB(db);
	}

	// Миграция данных для новых полей
	if (db.catalog) {
		db.catalog.forEach((cat) => {
			// Добавляем isVisible для категорий
			if (cat.isVisible === undefined) {
				cat.isVisible = true;
			}

			// Миграция десертов
			if (cat.desserts) {
				cat.desserts.forEach((dessert) => {
					// Если есть описание, мигрируем в fullDescription
					if (dessert.description && !dessert.fullDescription) {
						dessert.fullDescription = dessert.description;
					}
					// Добавляем недостающие поля
					if (dessert.shortDescription === undefined) {
						dessert.shortDescription = "";
					}
					if (dessert.unit === undefined) {
						dessert.unit = "";
					}
					if (dessert.priceNote === undefined) {
						dessert.priceNote = "";
					}
					if (!Array.isArray(dessert.photos)) {
						dessert.photos = dessert.photos ? [dessert.photos] : [];
					}
					// Если есть image но нет photos, добавляем
					if (dessert.image && !dessert.photos.length) {
						dessert.photos = [dessert.image];
					}
				});
			}
		});
		// Slug десертов: проставить/привести к виду slugify(name), уникальные
		syncDessertSlugs(db.catalog);
		saveDB(db);
	}

	// Сверка записей о бэкапах с диском (пункт 1 плана доработок):
	// удаляем только подтверждённые записи об отсутствующих архивах,
	// живые ZIP не трогаем, расписание не отключаем. Если записей нет —
	// JSON не переписывается.
	try {
		const report = reconcileBackupRecords(
			db.backups,
			path.join(__dirname, config.paths.backups),
		);
		if (report.changed) {
			db.backups = report.kept;
			saveDB(db);
		}
		console.log(`Сверка бэкапов: ${report.message}`);
	} catch (err) {
		console.error("Ошибка сверки записей бэкапов:", err);
	}

	renderIndex(db).catch((err) => console.error("Initial render error:", err));
});
