/**
 * Админ-панель - JavaScript
 */

(() => {
	// ============ СОСТОЯНИЕ ============
	let isAuthenticated = false;
	let data = null;
	let currentSection = "settings";

	const FALLBACK_COLOR_PRESETS = [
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

	function getColorPresets() {
		const presets = data?.settings?.colorPresets;
		return Array.isArray(presets) && presets.length > 0
			? presets
			: FALLBACK_COLOR_PRESETS;
	}

	function normalizeHex(val) {
		if (!val || typeof val !== "string") return "";
		const trimmed = val.trim();
		if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
			return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`.toUpperCase();
		}
		return /^#[0-9a-f]{6}$/i.test(trimmed) ? trimmed.toUpperCase() : "";
	}

	function isPresetMatchingScheme(presetColors, scheme) {
		if (!presetColors || !scheme) return false;
		const keys = ["primary", "primaryHover", "bg", "text", "cardBg"];
		return keys.every(
			(key) => normalizeHex(presetColors[key]) === normalizeHex(scheme[key]),
		);
	}

	function syncActiveColorPresetUI() {
		const content = document.getElementById("content");
		if (!content) return;
		const presetButtons = content.querySelectorAll(".color-preset[data-preset-name]");
		if (!presetButtons.length) return;

		const currentScheme = {
			primary: content.querySelector('[name="primary"]')?.value,
			primaryHover: content.querySelector('[name="primaryHover"]')?.value,
			bg: content.querySelector('[name="bg"]')?.value,
			text: content.querySelector('[name="text"]')?.value,
			cardBg: content.querySelector('[name="cardBg"]')?.value,
		};

		const presets = getColorPresets();
		presetButtons.forEach((el) => {
			const preset = presets.find((p) => p.name === el.dataset.presetName);
			const active = preset ? isPresetMatchingScheme(preset.colors, currentScheme) : false;
			el.classList.toggle("active", active);
			el.setAttribute("aria-pressed", String(active));
		});
	}

	// ============ ИНИЦИАЛИЗАЦИЯ ============
	async function init() {
		await checkAuth();
		initTheme();
		initEventListeners();

		if (isAuthenticated) {
			await loadData();
			showAdmin();
			await renderSection("settings");
		}
	}

	async function checkAuth() {
		try {
			const res = await fetch("/api/check-auth");
			const json = await res.json();
			isAuthenticated = json.authenticated;
		} catch {
			isAuthenticated = false;
		}
	}

	async function loadData() {
		try {
			const res = await fetch("/api/admin/data");
			if (res.status === 401) {
				showLogin();
				return;
			}
			data = await res.json();
		} catch (err) {
			showToast("Ошибка загрузки данных", "error");
		}
	}

	// ============ ТЕМА ============
	function initTheme() {
		const saved = localStorage.getItem("theme") || "light";
		document.documentElement.setAttribute("data-theme", saved);
		updateThemeIcon(saved);
	}

	function toggleTheme() {
		const current = document.documentElement.getAttribute("data-theme");
		const next = current === "dark" ? "light" : "dark";
		document.documentElement.setAttribute("data-theme", next);
		localStorage.setItem("theme", next);
		updateThemeIcon(next);
	}

	function updateThemeIcon(theme) {
		const icon = document.querySelector(".theme-icon");
		if (icon) icon.textContent = theme === "dark" ? "☀️" : "🌙";
	}

	// ============ СОБЫТИЯ ============
	function initEventListeners() {
		// Login
		document
			.getElementById("login-form")
			?.addEventListener("submit", handleLogin);

		// Theme
		document
			.getElementById("theme-toggle")
			?.addEventListener("click", toggleTheme);

		// Menu toggle
		document.getElementById("menu-toggle")?.addEventListener("click", () => {
			document.getElementById("sidebar")?.classList.toggle("open");
		});

		// Navigation
		document.querySelectorAll(".nav-item").forEach((btn) => {
			btn.addEventListener("click", async () => {
				const section = btn.dataset.section;
				document
					.querySelectorAll(".nav-item")
					.forEach((b) => b.classList.remove("active"));
				btn.classList.add("active");
				await renderSection(section);
				document.getElementById("sidebar")?.classList.remove("open");
			});
		});

		document.getElementById("content")?.addEventListener("click", (event) => {
			if (event.target.closest("#about-crop-save")) saveAboutPhotoCrop();
			if (event.target.closest("#about-crop-cancel")) closeAboutPhotoCrop();
		});

		// Logout
		document
			.getElementById("logout-btn")
			?.addEventListener("click", handleLogout);

		// Delegation for forms and buttons
		document
			.getElementById("content")
			?.addEventListener("click", handleDelegatedClick);
		document
			.getElementById("content")
			?.addEventListener("change", handleDelegatedChange);
		document.getElementById("content")?.addEventListener("input", handleColorPickerInput);
		document.getElementById("content")?.addEventListener("change", handleColorPickerInput);
		document
			.getElementById("content")
			?.addEventListener("submit", handleDelegatedSubmit);
		document.getElementById("content")?.addEventListener("input", handleColorInput);
		document.getElementById("content")?.addEventListener("input", (event) => {
			if (event.target && event.target.id === "catalog-search") handleCatalogSearch();
		});
		document.getElementById("content")?.addEventListener("input", handleGradientOpacityInput);
		document.getElementById("content")?.addEventListener("change", handleGradientOpacityChange);
	}

	function colorField(name, label, value, id = `color-${name}`) {
		const rawValue = /^#[0-9a-f]{3}$/i.test(value || "")
			? `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}`
			: value;
		const safeValue = /^#[0-9a-f]{6}$/i.test(rawValue || "") ? rawValue : "#000000";
		return `
			<div class="form-group color-field">
				<label for="${id}-hex">${label}</label>
				<div class="color-control" data-color-control>
					<span class="color-swatch-wrap" style="--color-swatch:${safeValue}">
						<input class="color-picker-input" type="color" id="${id}" name="${name}" value="${safeValue}" aria-label="Выбрать: ${label}">
					</span>
					<input class="color-hex-input" id="${id}-hex" type="text" inputmode="text" value="${safeValue}" maxlength="7" autocomplete="off" spellcheck="false" aria-label="HEX ${label}" aria-describedby="${id}-error">
					<span class="color-error" id="${id}-error" aria-live="polite" aria-hidden="true">Введите цвет в формате #RGB или #RRGGBB</span>
				</div>
			</div>`;
	}

	function setColorControl(control, value) {
		if (!control || !/^#[0-9a-f]{6}$/i.test(value || "")) return;
		const picker = control.querySelector('input[type="color"]');
		const hex = control.querySelector(".color-hex-input");
		const swatch = control.querySelector(".color-swatch-wrap");
		if (picker) picker.value = value;
		if (hex) hex.value = value.toUpperCase();
		if (swatch) swatch.style.setProperty("--color-swatch", value);
		control.classList.remove("is-invalid");
		hex?.removeAttribute("aria-invalid");
		hex?.setAttribute("aria-invalid", "false");
		control.querySelector(".color-error")?.setAttribute("aria-hidden", "true");
	}

	function handleColorPickerInput(event) {
		const picker = event.target.closest('.color-picker-input');
		if (!picker) return;
		setColorControl(picker.closest('[data-color-control]'), picker.value.toUpperCase());
		syncActiveColorPresetUI();
	}

	function handleGradientOpacityInput(event) {
		const target = event.target;
		if (target.name === "gradientOpacity") {
			const percent = document.getElementById("gradient-opacity-percent");
			if (percent) {
				percent.value = String(Math.round(Number(target.value) * 100));
				percent.dataset.lastValid = percent.value;
			}
			return;
		}
		if (target.name !== "gradientOpacityPercent") return;
		const raw = target.value.trim();
		if (!/^\d+(?:\.\d+)?$/.test(raw)) return;
		const percent = Math.min(100, Math.max(0, Number(raw)));
		const range = document.querySelector('#content [name="gradientOpacity"]');
		if (!Number.isFinite(percent) || !range) return;
		range.value = String(percent / 100);
		const snappedPercent = Math.round(Number(range.value) * 100);
		target.value = String(snappedPercent);
		target.dataset.lastValid = String(snappedPercent);
	}

	function handleGradientOpacityChange(event) {
		if (event.target.name !== "gradientOpacityPercent") return;
		const raw = event.target.value.trim();
		if (!/^\d+(?:\.\d+)?$/.test(raw)) {
			event.target.value = event.target.dataset.lastValid || "50";
			return;
		}
		const percent = Math.min(100, Math.max(0, Number(raw)));
		const range = document.querySelector('#content [name="gradientOpacity"]');
		if (!range) return;
		range.value = String(percent / 100);
		const snappedPercent = String(Math.round(Number(range.value) * 100));
		event.target.value = snappedPercent;
		event.target.dataset.lastValid = snappedPercent;
	}

	function handleColorInput(event) {
		const hex = event.target.closest(".color-hex-input");
		if (!hex) return;
		const control = hex.closest("[data-color-control]");
		const value = hex.value.trim();
		const valid = /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(value);
		control?.classList.toggle("is-invalid", !valid);
		control?.querySelector(".color-error")?.setAttribute("aria-hidden", String(valid));
		hex.setAttribute("aria-invalid", String(!valid));
		if (!valid) return;
		const expanded = value.length === 4
			? `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}`
			: value;
		setColorControl(control, expanded.toUpperCase());
		syncActiveColorPresetUI();
	}

	function validateColorFields(type) {
		const fieldsByType = {
			settings: ["primary", "primaryHover", "bg", "text", "cardBg"],
			hero: ["gradientStartColor", "gradientEndColor"],
			promo: ["backgroundColor", "textColor"],
		};
		const fieldNames = fieldsByType[type] || [];
		const invalid = fieldNames
			.map((name) => document.querySelector(`#content [name="${name}"]`)?.closest("[data-color-control]"))
			.find((control) => control?.classList.contains("is-invalid"));
		if (!invalid) return true;
		invalid.querySelector(".color-hex-input")?.focus();
		showToast("Исправьте некорректный HEX-цвет", "error");
		return false;
	}

	// ============ АВТОРИЗАЦИЯ ============
	async function handleLogin(e) {
		e.preventDefault();
		const password = document.getElementById("password").value;
		const errorEl = document.getElementById("login-error");

		try {
			const res = await fetch("/api/login", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ password }),
			});
			const json = await res.json();

			if (json.success) {
				isAuthenticated = true;
				await loadData();
				showAdmin();
				await renderSection("settings");
			} else {
				errorEl.style.display = "block";
			}
		} catch {
			errorEl.style.display = "block";
		}
	}

	async function handleLogout() {
		await fetch("/api/logout", { method: "POST" });
		isAuthenticated = false;
		data = null;
		showLogin();
	}

	function showLogin() {
		document.getElementById("login-screen").style.display = "flex";
		document.getElementById("admin-app").style.display = "none";
	}

	function showAdmin() {
		document.getElementById("login-screen").style.display = "none";
		document.getElementById("admin-app").style.display = "flex";
	}

	// ============ РЕНДЕРИНГ СЕКЦИЙ ============
	async function renderSection(section) {
		currentSection = section;
		const content = document.getElementById("content");
		if (!content) return;

		const templates = {
			settings: renderSettings,
			hero: renderHero,
			catalog: renderCatalog,
			promo: renderPromo,
			portfolio: renderPortfolio,
			faq: renderFAQ,
			reviews: renderReviews,
			about: renderAbout,
			sections: renderSections,
			analytics: renderAnalytics,
			backups: renderBackups,
		};

		const template = templates[section];
		if (template) {
			try {
				// await корректно работает и с синхронными функциями (вернёт строку),
				// и с асинхронными (дождётся Promise)
				const htmlContent = await template();
				content.innerHTML = `<div class="section active"><h2 class="section-title">${getSectionTitle(section)}</h2>${htmlContent}</div>`;

				// Инициализация Sortable после рендера
				if (["catalog", "portfolio", "sections", "faq", "reviews"].includes(section)) {
					setTimeout(initSortable, 100);
				}
				if (section === "promo") {
					setTimeout(initPromoPhotosSortable, 100);
				}
			} catch (err) {
				console.error(`Ошибка при рендеринге секции ${section}:`, err);
				content.innerHTML = `<div class="section active"><h2 class="section-title">${getSectionTitle(section)}</h2><p style="color:var(--danger);padding:20px">Ошибка загрузки раздела: ${err.message}</p></div>`;
			}
		}
	}

	function getSectionTitle(section) {
		const titles = {
			settings: "Настройки",
			hero: "Hero-секция",
			catalog: "Каталог",
			promo: "Промо-акция",
			portfolio: "Портфолио",
			faq: "FAQ",
			reviews: "Отзывы",
			about: "Обо мне",
			sections: "Секции",
			analytics: "Аналитика",
			backups: "Бэкапы",
		};
		return titles[section] || section;
	}

	// ============ SETTINGS ============
	function renderSettings() {
		const s = data?.settings || {};
		const cs = s.colorScheme || {};

		// Получаем чаты и каналы (миграция с socialLinks если нужно)
		const chats = s.chats || {
			whatsapp: s.socialLinks?.whatsapp || "",
			telegram: s.socialLinks?.telegram || "",
			instagram: s.socialLinks?.instagram || "",
			vk: s.socialLinks?.vk || "",
			max: s.socialLinks?.max || "",
			ok: "",
		};
		const channels = s.channels || {
			whatsapp: "",
			telegram: "",
			instagram: "",
			vk: "",
			max: "",
			ok: "",
		};

		return `
      <div class="card">
        <h3 class="card-title">Основная информация</h3>
        <div class="form-row">
          <div class="form-group">
            <label>Название сайта</label>
            <input type="text" name="siteName" value="${s.siteName || ""}">
          </div>
          <div class="form-group">
            <label>Имя кондитера</label>
            <input type="text" name="confectionerName" value="${s.confectionerName || ""}" placeholder="Отображается в поповере контактов">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Текст кнопки заказа</label>
            <input type="text" name="orderButtonText" value="${s.orderButtonText || ""}">
          </div>
          <div class="form-group">
            <label>Текст кнопки связи</label>
            <input type="text" name="contactButtonText" value="${s.contactButtonText || "Связаться с кондитером"}">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Телефон</label>
            <input type="text" name="phone" value="${s.contacts?.phone || ""}">
          </div>
          <div class="form-group">
            <label>Email</label>
            <input type="email" name="email" value="${s.contacts?.email || ""}">
          </div>
        </div>
        <div class="form-group form-group-full">
          <label>Адрес</label>
          <input type="text" name="address" value="${s.contacts?.address || ""}">
        </div>
        <div class="form-group form-group-full">
          <label>Информация о доставке</label>
          <input type="text" name="deliveryInfo" value="${s.deliveryInfo || ""}">
        </div>
        <div class="form-group form-group-full">
          <label>Копирайт</label>
          <input type="text" name="copyright" value="${s.copyright || ""}">
        </div>
      </div>

      <div class="card">
        <h3 class="card-title">💬 Чаты (ссылки для общения)</h3>
        <p style="color:var(--text-secondary);margin-bottom:15px;font-size:0.9rem">Личные чаты/аккаунты, куда клиент может написать. Отображаются в футере и поповере.</p>
        <div class="form-row">
          <div class="form-group">
            <label class="social-setting-label"><img src="/images/social/whatsapp.svg" alt="" class="social-setting-icon">WhatsApp</label>
            <input type="text" name="chat_whatsapp" value="${chats.whatsapp || ""}" placeholder="https://wa.me/...">
          </div>
          <div class="form-group">
            <label class="social-setting-label"><img src="/images/social/telegram.svg" alt="" class="social-setting-icon">Telegram</label>
            <input type="text" name="chat_telegram" value="${chats.telegram || ""}" placeholder="https://t.me/...">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="social-setting-label"><img src="/images/social/instagram.svg" alt="" class="social-setting-icon">Instagram</label>
            <input type="text" name="chat_instagram" value="${chats.instagram || ""}" placeholder="https://instagram.com/...">
          </div>
          <div class="form-group">
            <label class="social-setting-label"><img src="/images/social/vk.svg" alt="" class="social-setting-icon">VK</label>
            <input type="text" name="chat_vk" value="${chats.vk || ""}" placeholder="https://vk.com/...">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="social-setting-label"><img src="/images/social/max.svg" alt="" class="social-setting-icon">MAX</label>
            <input type="text" name="chat_max" value="${chats.max || ""}" placeholder="https://max.ru/...">
          </div>
          <div class="form-group">
            <label class="social-setting-label"><img src="/images/social/odnoklassniki.svg" alt="" class="social-setting-icon">OK</label>
            <input type="text" name="chat_ok" value="${chats.ok || ""}" placeholder="https://ok.ru/...">
          </div>
        </div>
      </div>

      <div class="card">
        <h3 class="card-title">📢 Каналы (ссылки для подписки)</h3>
        <p style="color:var(--text-secondary);margin-bottom:15px;font-size:0.9rem">Публичные каналы/страницы, на которые клиент может подписаться. Отображаются в блоке «Обо мне».</p>
        <div class="form-row">
          <div class="form-group">
            <label class="social-setting-label"><img src="/images/social/whatsapp.svg" alt="" class="social-setting-icon">WhatsApp</label>
            <input type="text" name="channel_whatsapp" value="${channels.whatsapp || ""}" placeholder="https://wa.me/...">
          </div>
          <div class="form-group">
            <label class="social-setting-label"><img src="/images/social/telegram.svg" alt="" class="social-setting-icon">Telegram</label>
            <input type="text" name="channel_telegram" value="${channels.telegram || ""}" placeholder="https://t.me/...">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="social-setting-label"><img src="/images/social/instagram.svg" alt="" class="social-setting-icon">Instagram</label>
            <input type="text" name="channel_instagram" value="${channels.instagram || ""}" placeholder="https://instagram.com/...">
          </div>
          <div class="form-group">
            <label class="social-setting-label"><img src="/images/social/vk.svg" alt="" class="social-setting-icon">VK</label>
            <input type="text" name="channel_vk" value="${channels.vk || ""}" placeholder="https://vk.com/...">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="social-setting-label"><img src="/images/social/max.svg" alt="" class="social-setting-icon">MAX</label>
            <input type="text" name="channel_max" value="${channels.max || ""}" placeholder="https://max.ru/...">
          </div>
          <div class="form-group">
            <label class="social-setting-label"><img src="/images/social/odnoklassniki.svg" alt="" class="social-setting-icon">OK</label>
            <input type="text" name="channel_ok" value="${channels.ok || ""}" placeholder="https://ok.ru/...">
          </div>
        </div>
      </div>

      <div class="card">
        <h3 class="card-title">Логотип</h3>
        <p class="logo-hint">Рекомендуется квадратный SVG или PNG (512×512). На его основе сайт автоматически обновит фавиконку браузера, иконки для Яндекс/Google и ярлыки для iOS/Android.</p>
        <div class="image-upload">
          <img src="${s.logoImage || ""}" class="image-preview" id="logo-preview" alt="Logo">
          <div>
            <input type="hidden" name="logoImage" value="${s.logoImage || ""}">
            <input type="file" id="logo-input" accept="image/svg+xml,image/png,image/webp,image/jpeg,image/x-icon" style="display:none">
            <button type="button" class="btn btn-secondary" onclick="document.getElementById('logo-input').click()">Загрузить логотип</button>
            <button type="button" class="btn btn-danger btn-sm" onclick="deleteImage('logoImage', 'logo-preview')">Удалить</button>
          </div>
        </div>
      </div>

      <div class="card">
        <h3 class="card-title">Цветовая схема</h3>
        <p class="color-scheme-hint">Выберите одну из готовых палитр или настройте оттенки вручную ниже.</p>
        <div class="color-grid" role="group" aria-label="Готовые цветовые схемы">
          ${getColorPresets()
				.map((preset) => {
					const isActive = isPresetMatchingScheme(preset.colors, cs);
					return `
            <button type="button"
                    class="color-preset ${isActive ? "active" : ""}"
                    data-preset-name="${preset.name}"
                    aria-pressed="${isActive}"
                    onclick="applyColorPreset('${preset.name.replace(/'/g, "\\'")}')">
              <span class="color-preset-name">${preset.name}</span>
              <span class="color-preview" aria-hidden="true">
                <span class="color-dot" style="background:${preset.colors.primary}" title="Основной: ${preset.colors.primary}"></span>
                <span class="color-dot" style="background:${preset.colors.primaryHover}" title="Наведение: ${preset.colors.primaryHover}"></span>
                <span class="color-dot" style="background:${preset.colors.bg}" title="Фон: ${preset.colors.bg}"></span>
                <span class="color-dot" style="background:${preset.colors.cardBg}" title="Карточки: ${preset.colors.cardBg}"></span>
                <span class="color-dot" style="background:${preset.colors.text}" title="Текст: ${preset.colors.text}"></span>
              </span>
            </button>
          `;
				})
				.join("")}
        </div>
        <div class="form-row">
          <div class="form-group">
            ${colorField("primary", "Основной цвет", cs.primary || "#E8A87C")}
          </div>
          <div class="form-group">
            ${colorField("primaryHover", "Цвет при наведении", cs.primaryHover || "#D48D5F")}
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            ${colorField("bg", "Фон", cs.bg || "#FFF8F5")}
          </div>
          <div class="form-group">
            ${colorField("text", "Текст", cs.text || "#333333")}
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            ${colorField("cardBg", "Карточки", cs.cardBg || "#FFFFFF")}
          </div>
        </div>
      </div>

      <div class="form-actions">
        <button type="button" class="btn btn-primary" data-action="save" data-type="settings">💾 Сохранить</button>
      </div>
    `;
	}

	// ============ HERO ============
	function renderHero() {
		const h = data?.hero || {};

		return `
      <div class="card">
        <h3 class="card-title">Настройки Hero-секции</h3>
        <div class="form-group form-group-full">
          <label>Заголовок</label>
          <input type="text" name="heroTitle" value="${h.title || ""}">
        </div>
        <div class="form-group form-group-full">
          <label>Подзаголовок</label>
          <textarea name="heroSubtitle" rows="3" class="hero-subtitle-text">${h.subtitle || ""}</textarea>
        </div>
        <div class="form-group form-group-full">
          <label>Текст кнопки</label>
          <input type="text" name="heroButtonText" value="${h.buttonText || ""}">
        </div>
        <div class="form-group form-group-full">
          <label>Фоновое изображение</label>
          <div class="image-upload">
            <img src="${h.backgroundImage || ""}" class="image-preview ${h.backgroundImage ? "" : "hidden"}" id="hero-bg-preview" alt="Background">
            <div class="image-upload-buttons">
              <input type="hidden" name="heroBackgroundImage" value="${h.backgroundImage || ""}">
              <input type="file" id="hero-bg-input" accept="image/*" style="display:none">
              <button type="button" class="btn btn-secondary" onclick="document.getElementById('hero-bg-input').click()">Загрузить</button>
              <button type="button" class="btn btn-danger" data-action="deleteHeroBackground" ${h.backgroundImage ? "" : "hidden"}>Удалить фоновое изображение</button>
            </div>
          </div>
        </div>
        <div class="toggle-group">
          <label class="toggle">
            <input type="checkbox" name="gradientEnabled" ${h.gradientSettings?.enabled ? "checked" : ""}>
            <span class="toggle-slider"></span>
          </label>
          <label>Градиент</label>
        </div>
        <div class="form-row">
          <div class="form-group">
            ${colorField("gradientStartColor", "Цвет градиента (начало)", h.gradientSettings?.startColor || "#000000")}
          </div>
          <div class="form-group">
            ${colorField("gradientEndColor", "Цвет градиента (конец)", h.gradientSettings?.endColor || "#000000")}
          </div>
        </div>
        <div class="form-group gradient-opacity-control">
          <label for="gradient-opacity-range">Прозрачность градиента</label>
          <div class="gradient-opacity-row">
            <input type="range" id="gradient-opacity-range" name="gradientOpacity" min="0" max="1" step="0.1" value="${Number.isFinite(Number(h.gradientSettings?.opacity)) ? Number(h.gradientSettings.opacity) : 0.5}">
            <div class="gradient-opacity-value-wrap">
              <input type="number" id="gradient-opacity-percent" name="gradientOpacityPercent" min="0" max="100" step="10" value="${Math.round((Number.isFinite(Number(h.gradientSettings?.opacity)) ? Number(h.gradientSettings.opacity) : 0.5) * 100)}" inputmode="numeric" aria-label="Прозрачность градиента, процентов">
              <span aria-hidden="true">%</span>
            </div>
          </div>
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-primary" data-action="save" data-type="hero">💾 Сохранить</button>
      </div>
    `;
	}

	// ============ CATALOG ============
	function renderCatalog() {
		const catalog = data?.catalog || [];
		const catalogTitle = data?.catalogTitle || "Каталог";
		const MAX_VISIBLE_DESSERTS = 3;

		return `
	     <div class="card">
	       <h3 class="card-title">Настройки раздела</h3>
	       <div class="form-group form-group-full">
	         <label>Заголовок</label>
	         <input type="text" name="catalogTitle" value="${catalogTitle}" class="input">
	       </div>
	       <button type="button" class="btn btn-primary btn-sm" data-action="saveCatalogTitle" style="margin-bottom:20px">💾 Сохранить заголовок</button>
	       <hr style="margin:15px 0;border:none;border-top:1px solid var(--border)">
	       <h3 class="card-title">Категории и десерты</h3>
	       <div class="catalog-search-bar">
	         <input type="search" id="catalog-search" class="input catalog-search-input" placeholder="🔍 Поиск по названию…" autocomplete="off" aria-label="Поиск по названию в каталоге">
	         <button type="button" class="btn btn-sm btn-secondary catalog-search-clear" data-action="clearCatalogSearch" title="Очистить поиск" hidden>✕</button>
	         <span class="catalog-search-count" id="catalog-search-count" aria-live="polite"></span>
	       </div>
	       <button type="button" class="btn btn-primary" style="margin-bottom:15px" data-action="addCategory">+ Добавить категорию</button>
	       <div id="catalog-list">
	         <p class="catalog-search-empty" id="catalog-search-empty" hidden>Ничего не найдено</p>
	         ${catalog
				.map(
					(cat) => {
						const sortedDesserts = (cat.desserts || []).sort((a, b) => (a.order || 0) - (b.order || 0));
						const totalDesserts = sortedDesserts.length;
						const hasMore = totalDesserts > MAX_VISIBLE_DESSERTS;
						return `
	           <div class="catalog-category ${!cat.isVisible ? "category-hidden" : ""}" data-category-id="${cat.id}" data-category-name="${(cat.name || "").toLowerCase()}">
	             <div class="category-header">
	               <span class="drag-handle" style="cursor:grab;margin-right:10px;color:#999;font-size:18px">☰</span>
	               <div class="form-group" style="flex:1;margin:0">
	                 <label for="catName_${cat.id}" style="font-size:0.85rem;color:var(--text-secondary);margin-bottom:4px">Название категории</label>
	                 <input type="text" id="catName_${cat.id}" name="catName_${cat.id}" value="${cat.name}" class="input" style="width:100%" placeholder="Название категории">
	               </div>
	               <label class="toggle" style="margin:0 8px" title="Показывать на сайте">
	                 <input type="checkbox" name="catVisible_${cat.id}" ${cat.isVisible !== false ? "checked" : ""} onchange="saveCategoryVisibility('${cat.id}')">
	                 <span class="toggle-slider"></span>
	               </label>
	               <button type="button" class="btn btn-sm btn-secondary" data-action="saveCategoryName" data-id="${cat.id}" title="Сохранить название">💾</button>
	               <button type="button" class="btn btn-sm btn-danger" data-action="deleteCategory" data-id="${cat.id}" title="Удалить категорию">🗑️</button>
	             </div>
	             <button type="button" class="btn btn-sm btn-primary" style="margin-bottom:10px" data-action="addDessert" data-cat="${cat.id}">+ Добавить десерт</button>
	             <div class="desserts-list ${hasMore ? "has-collapsed" : ""}" data-category-id="${cat.id}">
	               ${sortedDesserts
								.map(
									(d, idx) => `
	                  <div class="dessert-item ${dessertListItemClass(d)} ${hasMore && idx >= MAX_VISIBLE_DESSERTS ? "dessert-collapsed" : ""}" data-dessert-id="${d.id}" data-dessert-name="${(d.name || "").toLowerCase()}" data-dessert-name-orig="${d.name || ""}">
	                    <span class="drag-handle" style="cursor:grab;margin-right:10px;color:#999;font-size:18px;align-self:center">☰</span>
	                    <div class="dessert-img-wrapper">
	                      ${d.image ? `<img src="${d.image}" alt="${d.name}">` : '<div class="dessert-no-image"><svg viewBox="0 0 24 24" width="32" height="32"><path fill="#999" d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"/></svg></div>'}
	                    </div>
	                   <div class="dessert-item-info">
	                     <div class="dessert-item-name">
	                       <span class="dessert-name-text">${d.name}</span>
	                       ${dessertStatusBadge(d)}
	                     </div>
	                     <div class="dessert-item-price">${d.price} ${d.unit || "₽"}</div>
	                   </div>
	                   <div class="list-item-actions dessert-item-actions">
	                     <label class="toggle dessert-visibility-toggle" title="${d.isAvailable === false ? "Опубликовать на сайте" : "Скрыть на сайте"}">
	                       <input type="checkbox" data-action="toggleDessertVisibility" data-id="${d.id}" ${d.isAvailable !== false ? "checked" : ""}>
	                       <span class="toggle-slider"></span>
	                     </label>
	                     <button type="button" class="btn btn-sm btn-secondary" data-action="editDessert" data-id="${d.id}" data-cat="${cat.id}" title="Редактировать">✏️</button>
	                     <button type="button" class="btn btn-sm btn-danger" data-action="deleteDessert" data-id="${d.id}" title="Удалить">🗑️</button>
	                   </div>
	                 </div>
	               `,
								)
								.join("")}
	             </div>
	             ${hasMore
								? `<button type="button" class="btn btn-sm btn-secondary btn-toggle-desserts" data-action="toggleDesserts" data-cat="${cat.id}" style="margin-top:10px">Показать все десерты (${totalDesserts})</button>`
								: ""}
	           </div>
	         `;
					})
				.join("")}
	       </div>
	     </div>
	   `;
	}

	// Экранирование текста для безопасной подсветки совпадений
	function escapeHtml(str) {
		return String(str)
			.replace(/&/g, "\x26amp;")
			.replace(/</g, "\x26lt;")
			.replace(/>/g, "\x26gt;")
			.replace(/"/g, "\x26quot;")
			.replace(/'/g, "\x26#39;");
	}

	// Подсветка совпадения запроса в названии десерта
	function highlightMatch(text, query) {
		const safeText = escapeHtml(text);
		if (!query) return safeText;
		const lower = text.toLowerCase();
		const idx = lower.indexOf(query);
		if (idx === -1) return safeText;
		const before = escapeHtml(text.slice(0, idx));
		const match = escapeHtml(text.slice(idx, idx + query.length));
		const after = escapeHtml(text.slice(idx + query.length));
		return `${before}<mark class="catalog-search-hl">${match}</mark>${after}`;
	}

	// Живой поиск по названию в каталоге: фильтрует десерты и категории,
	// раскрывает свёрнутые списки, подсвечивает совпадения и показывает счётчик.
	function handleCatalogSearch() {
		const input = document.getElementById("catalog-search");
		const list = document.getElementById("catalog-list");
		if (!input || !list) return;

		const query = (input.value || "").trim().toLowerCase();
		const empty = document.getElementById("catalog-search-empty");
		const countEl = document.getElementById("catalog-search-count");
		const clearBtn = document.querySelector('[data-action="clearCatalogSearch"]');

		// Сброс подсветки
		list.querySelectorAll(".dessert-name-text").forEach((el) => {
			const orig = el.dataset.origName ?? el.textContent;
			el.dataset.origName = orig;
			el.textContent = orig;
		});

		// Без запроса — восстановить обычный вид
		if (!query) {
			list.querySelectorAll(".dessert-item").forEach((el) => {
				el.hidden = false;
				el.classList.remove("search-expanded");
			});
			list.querySelectorAll(".catalog-category").forEach((el) => {
				el.hidden = false;
				el.classList.remove("search-hidden");
			});
			list.querySelectorAll(".desserts-list").forEach((el) => {
				el.classList.remove("search-forced-expand");
			});
			list.querySelectorAll(".btn-toggle-desserts").forEach((el) => {
				el.hidden = false;
			});
			if (empty) empty.hidden = true;
			if (countEl) countEl.textContent = "";
			if (clearBtn) clearBtn.hidden = true;
			return;
		}

		let totalMatches = 0;
		list.querySelectorAll(".catalog-category").forEach((catEl) => {
			const catName = catEl.dataset.categoryName || "";
			const categoryMatches = catName.includes(query);
			let categoryHasMatch = false;

			catEl.querySelectorAll(".dessert-item").forEach((itemEl) => {
				const name = itemEl.dataset.dessertName || "";
				const match = categoryMatches || name.includes(query);
				itemEl.hidden = !match;
				if (match) {
					categoryHasMatch = true;
					totalMatches++;
					const nameEl = itemEl.querySelector(".dessert-name-text");
					if (nameEl) {
						const orig = nameEl.dataset.origName ?? nameEl.textContent;
						nameEl.dataset.origName = orig;
						if (!categoryMatches) nameEl.innerHTML = highlightMatch(orig, query);
					}
				}
			});

			catEl.hidden = !categoryHasMatch;
			catEl.classList.toggle("search-hidden", !categoryHasMatch);
			// Раскрыть свёрнутый список, чтобы были видны все совпадения
			catEl.querySelectorAll(".desserts-list").forEach((el) =>
				el.classList.add("search-forced-expand"),
			);
			catEl.querySelectorAll(".btn-toggle-desserts").forEach((el) => {
				el.hidden = true;
			});
		});

		if (empty) empty.hidden = totalMatches > 0;
		if (countEl)
			countEl.textContent = totalMatches > 0 ? `Найдено: ${totalMatches}` : "Ничего не найдено";
		if (clearBtn) clearBtn.hidden = false;
	}

	function clearCatalogSearch() {
		const input = document.getElementById("catalog-search");
		if (input) input.value = "";
		handleCatalogSearch();
		input?.focus();
	}

	// ============ PROMO ============
	function renderPromo() {
		const p = data?.promo || {};

		return `
      <div class="card">
        <h3 class="card-title">Настройки раздела</h3>
        <div class="toggle-group">
          <label class="toggle">
            <input type="checkbox" name="promoEnabled" ${p.enabled ? "checked" : ""}>
            <span class="toggle-slider"></span>
          </label>
          <label>Включить промо-акцию</label>
        </div>
        <div class="form-group form-group-full">
          <label>Заголовок</label>
          <input type="text" name="promoTitle" value="${p.title || ""}">
        </div>
        <div class="form-group form-group-full">
          <label>Текст</label>
          <textarea name="promoText" rows="3">${p.text || ""}</textarea>
        </div>
        <div class="form-group form-group-full">
          <label>Текст кнопки</label>
          <input type="text" name="promoButtonText" value="${p.buttonText || ""}">
        </div>
        <div class="form-group form-group-full">
          <label>Фоновое изображение</label>
          <div class="image-upload">
            <img src="${p.backgroundImage || ""}" class="image-preview" id="promo-bg-preview" alt="Background">
            <div>
              <input type="hidden" name="promoBackgroundImage" value="${p.backgroundImage || ""}">
              <input type="file" id="promo-bg-input" accept="image/*" style="display:none">
              <button type="button" class="btn btn-secondary" onclick="document.getElementById('promo-bg-input').click()">Загрузить</button>
              <button type="button" class="btn btn-danger" data-action="deletePromoBackground" ${p.backgroundImage ? "" : "hidden"}>Удалить фон</button>
            </div>
          </div>
        </div>
        <div class="form-group form-group-full">
          ${colorField("backgroundColor", "Цвет фона (если нет изображения)", p.backgroundColor || "#e8a87c", "promo-background-color")}
        </div>
        <div class="form-group form-group-full">
          ${colorField("textColor", "Цвет текста", p.textColor || "#333333", "promo-text-color")}
        </div>
        <div class="form-group form-group-full">
          <label>Фотографии акции (первое фото — главное)</label>
          <div class="photos-grid promo-photos-sortable" id="promo-photos-grid">
            ${(p.images || []).map((photo, i) => `
              <div class="photo-item promo-photo-item" data-photo="${encodeURIComponent(photo)}" title="Перетащите, чтобы изменить порядок">
                <img class="promo-photo-img" src="${photo}" alt="Фото акции ${i + 1}">
                <button type="button" class="btn btn-xs photo-btn-top-right photo-btn-delete" data-action="deletePromoPhoto" data-photo="${encodeURIComponent(photo)}" title="Удалить фото">×</button>
              </div>`).join("")}
          </div>
          <input type="file" id="promo-photos-input" accept="image/*" multiple style="display:none">
          <button type="button" class="btn btn-secondary btn-sm" data-action="addPromoPhotos">+ Добавить фото</button>
          <p class="hint-text">💡 За раз можно загрузить до 50 фото, размер каждого — не более 15 МБ</p>
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-primary" data-action="save" data-type="promo">💾 Сохранить</button>
      </div>
    `;
	}

	// ============ PORTFOLIO ============
	function renderPortfolio() {
		const portfolio = data?.portfolio || {
			categories: [],
			subtitle: "",
			title: "Портфолио",
		};
		const categories = portfolio.categories || [];
		const MAX_VISIBLE_PHOTOS = 6;

		return `
      <div class="card">
        <h3 class="card-title">Настройки раздела</h3>
        <div class="form-row">
          <div class="form-group" style="flex:1">
            <label>Заголовок</label>
            <input type="text" id="portfolio-title" value="${portfolio.title || "Портфолио"}" class="input" placeholder="Название раздела">
          </div>
          <div class="form-group" style="flex:2">
            <label>Подзаголовок</label>
            <textarea id="portfolio-subtitle" rows="3" class="portfolio-subtitle-text" placeholder="Краткое описание раздела">${portfolio.subtitle || ""}</textarea>
          </div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-action="savePortfolioSettings" style="margin-top:10px">💾 Сохранить заголовки</button>
        <hr style="margin:20px 0;border:none;border-top:1px solid var(--border)">
        <h3 class="card-title">Категории</h3>
        <p class="hint-text">💡 Перетащите категории для изменения порядка</p>
        <button type="button" class="btn btn-primary" style="margin-bottom:15px" data-action="addPortfolioCategory">+ Добавить категорию</button>
        <div id="portfolio-list" class="sortable-list portfolio-sortable">
          ${categories
				.map(
					(cat) => `
            <div class="catalog-category portfolio-cat ${!cat.isVisible ? "category-hidden" : ""}" data-category-id="${cat.id}">
              <div class="category-header">
                <span class="drag-handle" style="cursor:grab;margin-right:10px;color:#999">☰</span>
                <input type="text" name="portCatName_${cat.id}" value="${cat.name}" class="input" style="flex:1;margin-right:10px" placeholder="Название категории">
                <label class="toggle" style="margin:0 8px" title="Показывать на сайте">
                  <input type="checkbox" name="portCatVisible_${cat.id}" ${cat.isVisible !== false ? "checked" : ""} onchange="savePortfolioCategoryVisibility('${cat.id}')">
                  <span class="toggle-slider"></span>
                </label>
                <button type="button" class="btn btn-sm btn-secondary" data-action="savePortfolioCategoryName" data-id="${cat.id}" title="Сохранить название">💾</button>
                <button type="button" class="btn btn-sm btn-danger" data-action="deletePortfolioCategory" data-id="${cat.id}" title="Удалить категорию">🗑️</button>
              </div>
              
              <div class="portfolio-photos-section" id="photos-section-${cat.id}">
                <div class="photos-row photos-sortable" id="photos-row-${cat.id}" data-category="${cat.id}">
                  ${(cat.photos || [])
							.map(
								(photo, i) => `
                     <div class="photo-thumb ${cat.coverPhoto === photo ? "photo-cover" : ""} ${i === 0 && !cat.coverPhoto ? "photo-cover" : ""}" 
                         data-index="${i}" data-photo="${encodeURIComponent(photo)}">
                      <img src="${photo}" alt="Фото ${i + 1}">
                      <button type="button" class="btn btn-xs photo-btn-top-left photo-btn-cover" data-action="setPortfolioCover" data-cat="${cat.id}" data-photo="${encodeURIComponent(photo)}" title="Сделать обложкой">★</button>
                      <button type="button" class="btn btn-xs photo-btn-top-right photo-btn-delete" data-action="deletePortfolioPhoto" data-cat="${cat.id}" data-photo="${encodeURIComponent(photo)}" title="Удалить">×</button>
                      ${cat.coverPhoto === photo || (i === 0 && !cat.coverPhoto) ? '<span class="cover-badge">Обложка</span>' : ""}
                    </div>
                  `,
							)
							.join("")}
                </div>
                ${(cat.photos || []).length > MAX_VISIBLE_PHOTOS
							? `
                  <button type="button" class="btn btn-sm btn-secondary" onclick="togglePhotosGrid('${cat.id}')" id="toggle-btn-${cat.id}" style="margin-top:10px">
                    Показать все ${(cat.photos || []).length} фото
                  </button>
                `
							: ""
						}
              </div>
              
              <button type="button" class="btn btn-sm btn-secondary" style="margin-top:10px" data-action="addPortfolioPhoto" data-cat="${cat.id}">+ Добавить фото</button>
              <p class="hint-text">💡 За раз можно загрузить до 50 фото, размер каждого — не более 15 МБ</p>
            </div>
          `,
				)
				.join("")}
      </div>
    `;
	}

	// Функции для работы с портфолио
	window.savePortfolioSettings = async () => {
		const title =
			document.getElementById("portfolio-title")?.value || "Портфолио";
		const subtitle = document.getElementById("portfolio-subtitle")?.value || "";
		data.portfolio = data.portfolio || { categories: [] };
		data.portfolio.title = title;
		data.portfolio.subtitle = subtitle;
		// Также сохраняем в portfolioTitle для отображения на сайте
		data.portfolioTitle = title;
		const saved = await savePortfolioData();
		if (saved) {
			showToast("Заголовки сохранены!");
		}
	};

	window.savePortfolioCategoryName = async (id) => {
		const input = document.querySelector(`[name="portCatName_${id}"]`);
		if (!input) return;
		const cat = data.portfolio?.categories?.find((c) => c.id === id);
		if (cat) {
			cat.name = input.value;
			await savePortfolioData();
			showToast("Название сохранено!");
		}
	};

	window.savePortfolioCategoryVisibility = async (id) => {
		const checkbox = document.querySelector(`[name="portCatVisible_${id}"]`);
		if (!checkbox) return;
		const cat = data.portfolio?.categories?.find((c) => c.id === id);
		if (cat) {
			cat.isVisible = checkbox.checked;
			await savePortfolioData();

			// Update visual state immediately
			const catElement = document.querySelector(
				`.portfolio-cat[data-category-id="${id}"]`,
			);
			if (catElement) {
				catElement.classList.toggle("category-hidden", !checkbox.checked);
			}
		}
	};

	window.setPortfolioCover = async (catId, photoEncoded) => {
		const photo = decodeURIComponent(photoEncoded);
		const cat = data.portfolio?.categories?.find((c) => c.id === catId);
		if (cat) {
			cat.coverPhoto = photo;
			await savePortfolioData();
			await renderSection("portfolio");
			showToast("Обложка установлена!");
		}
	};

	window.togglePhotosGrid = (catId) => {
		const row = document.getElementById(`photos-row-${catId}`);
		const btn = document.getElementById(`toggle-btn-${catId}`);
		if (!row) return;

		const isExpanded = row.classList.contains("expanded");
		row.classList.toggle("expanded");
		if (btn) {
			btn.textContent = isExpanded
				? `Показать все ${row.children.length} фото`
				: "Свернуть";
		}
	};

	async function savePortfolioData() {
		// Sync categories order from DOM before saving
		const portfolioList = document.getElementById("portfolio-list");
		if (portfolioList) {
			const items = [...portfolioList.querySelectorAll(".portfolio-cat")];
			const reorderedCats = items
				.map((el) => {
					const cat = data.portfolio?.categories?.find(
						(c) => c.id === el.dataset.categoryId,
					);
					if (cat) cat.order = items.indexOf(el);
					return cat;
				})
				.filter(Boolean);
			data.portfolio.categories = reorderedCats;
		}

		const res = await fetch("/api/admin/portfolio", {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(data.portfolio),
		});
		if (!res.ok) {
			showToast("Ошибка сохранения", "error");
			return false;
		}
		await loadData();
		return true;
	}

	async function savePromoImages() {
		const images = [...(data.promo?.images || [])];
		const res = await fetch("/api/admin/promo", {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ ...data.promo, images }),
		});
		if (!res.ok) {
			showToast("Ошибка сохранения фотографий", "error");
			return false;
		}
		await loadData();
		await renderSection("promo");
		setTimeout(initPromoPhotosSortable, 100);
		return true;
	}

	async function uploadPromoPhotos(fileList) {
		const files = Array.from(fileList || []);
		if (!files.length) return;
		data.promo = data.promo || { enabled: false, images: [] };
		data.promo.images = data.promo.images || [];
		for (const file of files) {
			try {
				const formData = new FormData();
				formData.append("file", file);
				formData.append("folder", "promo");
				const response = await fetch("/api/admin/upload", { method: "POST", body: formData });
				const result = await response.json();
				if (result.url) data.promo.images.push(result.url);
			} catch (error) {
				console.error("Promo photo upload failed", error);
			}
		}
		await savePromoImages();
		setTimeout(initPromoPhotosSortable, 100);
		showToast(`Загружено ${files.length} фото`);
	}

	async function deletePromoPhoto(photoEncoded) {
		if (typeof photoEncoded !== "string") return;
		const photo = decodeURIComponent(photoEncoded);
		// Индекс определяем по актуальному списку, а не по устаревшему data-index из DOM
		// (после перетаскивания атрибут не обновляется).
		const index = (data.promo?.images || []).indexOf(photo);
		if (index === -1) return;
		try {
			const response = await fetch(`/api/admin/promo/images/${index}`, {
				method: "DELETE",
			});
			const result = await response.json();
			if (!response.ok || !result.success) {
				throw new Error(result.error || "Не удалось удалить фото акции");
			}

			data.promo.images = result.images || [];
			await loadData();
			await renderSection("promo");
			setTimeout(initPromoPhotosSortable, 100);
			showToast("Фото акции удалено");
		} catch (error) {
			console.error("Promo photo deletion failed:", error);
			showToast(error.message || "Ошибка удаления фото акции", "error");
		}
	}

	// ============ FAQ ============
	function renderFAQ() {
		const faq = data?.faq || [];
		const faqTitle = data?.faqTitle || "Частые вопросы";

		return `
      <div class="card">
        <h3 class="card-title">Настройки раздела</h3>
        <div class="form-row">
          <div class="form-group" style="flex:1">
            <label>Заголовок</label>
            <input type="text" id="faq-title" value="${faqTitle}" class="input" placeholder="Название раздела">
          </div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-action="saveFAQSettings" style="margin-top:10px">💾 Сохранить заголовок</button>
        <hr style="margin:20px 0;border:none;border-top:1px solid var(--border)">
        <h3 class="card-title">Вопросы и ответы</h3>
        <p class="hint-text">💡 Перетащите вопросы для изменения порядка</p>
        <button type="button" class="btn btn-primary" style="margin-bottom:15px" data-action="addFAQ">+ Добавить вопрос</button>
        <div id="faq-list" class="sortable-list faq-sortable">
          ${faq
				.map(
					(item, i) => `
            <div class="list-item faq-item-admin ${item.isVisible === false ? "faq-hidden" : ""}" data-faq-id="${item.id}" data-index="${i}">
              <span class="drag-handle faq-drag">☰</span>
              <div class="list-item-info">
                <strong>${item.question}</strong>
                <p style="color:var(--text-secondary);font-size:0.9rem">${item.answer?.substring(0, 50)}...</p>
              </div>
              <div class="list-item-actions">
                <label class="toggle" style="margin:0 8px" title="Показывать на сайте">
                  <input type="checkbox" ${item.isVisible !== false ? "checked" : ""} data-action="toggleFAQVisibility" data-index="${i}">
                  <span class="toggle-slider"></span>
                </label>
                <button type="button" class="btn btn-sm btn-secondary" data-action="editFAQ" data-index="${i}">✏️</button>
                <button type="button" class="btn btn-sm btn-danger" data-action="deleteFAQ" data-index="${i}">🗑️</button>
              </div>
            </div>
          `,
				)
				.join("")}
      </div>
    `;
	}

	// ============ REVIEWS ============
	function renderReviews() {
		const reviews = data?.reviews || [];
		const reviewsTitle = data?.reviewsTitle || "Отзывы";
		const reviewsVisible = data?.reviewsVisible !== false;

		return `
      <div class="card">
        <h3 class="card-title">Настройки раздела</h3>
        <div class="form-row">
          <div class="form-group" style="flex:1">
            <label>Заголовок</label>
            <input type="text" id="reviews-title" value="${reviewsTitle}" class="input" placeholder="Название раздела">
          </div>
          <div class="form-group">
            <label>Показывать раздел</label>
            <label class="toggle">
              <input type="checkbox" id="reviews-visible" ${reviewsVisible ? "checked" : ""}>
              <span class="toggle-slider"></span>
            </label>
          </div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-action="saveReviewsSettings" style="margin-top:10px">💾 Сохранить</button>
        <hr style="margin:20px 0;border:none;border-top:1px solid var(--border)">
        <h3 class="card-title">Список отзывов</h3>
        <p class="hint-text">💡 Перетащите отзывы для изменения порядка</p>
        <p class="hint-text">📌 В отзыве можно указать текст или загрузить скриншот.</p>
        <button type="button" class="btn btn-primary" style="margin-bottom:15px" data-action="addReview">+ Добавить отзыв</button>
   <div id="reviews-list" class="sortable-list">
			  ${reviews
				.map(
					(item, i) => `
            <div class="list-item review-item-admin ${item.isVisible === false ? "review-hidden" : ""}" data-review-id="${item.id}" data-index="${i}">
              <span class="drag-handle" style="cursor:grab;margin-right:10px;color:#999;font-size:18px">☰</span>
              <div class="list-item-info">
                <strong>${item.clientName}</strong>
                <p style="color:var(--text-secondary);font-size:0.9rem">${item.screenshot ? "🖼️ Скриншот" : `"${(item.text || "").substring(0, 50)}..."`}</p>
              </div>
              <div class="list-item-actions">
                <label class="toggle" style="margin:0 8px" title="Показывать на сайте">
                  <input type="checkbox" ${item.isVisible !== false ? "checked" : ""} onchange="toggleReviewVisibility('${i}')">
                  <span class="toggle-slider"></span>
                </label>
                <button type="button" class="btn btn-sm btn-secondary" data-action="editReview" data-index="${i}">✏️</button>
                <button type="button" class="btn btn-sm btn-danger" data-action="deleteReview" data-index="${i}">🗑️</button>
              </div>
            </div>
          `,
				)
				.join("")}
      </div>
    `;
	}

	// ============ ABOUT ============
	function renderAbout() {
		const a = data?.about || {};
		const aboutTitle = data?.aboutTitle || "Обо мне";

		return `
      <div class="card">
        <h3 class="card-title">Настройки раздела</h3>
        <div class="form-group form-group-full">
          <label>Заголовок</label>
          <input type="text" name="aboutTitle" value="${aboutTitle}" class="input">
        </div>
        <div class="form-group form-group-full">
          <label>Текст о себе</label>
          <textarea name="aboutText" rows="6">${a.text || ""}</textarea>
        </div>
        <div class="form-group form-group-full">
          <label>Подпись канала</label>
          <input type="text" name="channelCaption" value="${a.channelCaption || ""}">
        </div>
        <div class="form-group form-group-full">
          <label>Фото</label>
		  <p class="hint-text">Перед загрузкой выберите область фото для сайта. Сохраняется формат 3:4.</p>
          <div class="image-upload">
		    <img src="${a.photo || ""}" class="image-preview about-image-preview ${a.photo ? "" : "hidden"}" id="about-photo-preview" alt="Фото обо мне">
            <div>
              <input type="hidden" name="aboutPhoto" value="${a.photo || ""}">
              <input type="file" id="about-photo-input" accept="image/*" style="display:none">
              <button type="button" class="btn btn-secondary" onclick="document.getElementById('about-photo-input').click()">Загрузить</button>
              <button type="button" class="btn btn-danger btn-sm" onclick="deleteImage('aboutPhoto', 'about-photo-preview')">Удалить</button>
            </div>
          </div>
		  <div id="about-crop-modal" class="crop-modal" hidden>
		    <div class="crop-modal-content">
		      <h3>Обрезка фото</h3>
		      <p class="hint-text">Перемещайте и масштабируйте фото, чтобы выбрать область 3:4.</p>
		      <div class="about-crop-stage"><img id="about-crop-image" alt="Выбор области фото"></div>
		      <div class="form-actions">
		        <button type="button" class="btn btn-primary" id="about-crop-save">Обрезать и сохранить</button>
		        <button type="button" class="btn btn-secondary" id="about-crop-cancel">Отмена</button>
		      </div>
		    </div>
		  </div>
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-primary" data-action="save" data-type="about">💾 Сохранить</button>
      </div>
    `;
	}

	// ============ SECTIONS ============
	function renderSections() {
		const sections = data?.sections || [];
		const allSections = [
			"catalog",
			"promo",
			"portfolio",
			"faq",
			"reviews",
			"about",
		];
		const titles = {
			catalog: "🧁 Каталог",
			promo: "🎁 Промо",
			portfolio: "📸 Портфолио",
			faq: "❓ FAQ",
			reviews: "⭐ Отзывы",
			about: "👩‍🍳 Обо мне",
		};

		return `
      <div class="card">
        <h3 class="card-title">Порядок секций (перетащите для изменения)</h3>
        <ul id="sections-sortable" class="list-item" style="flex-direction:column;gap:10px">
          ${sections
				.filter((s) => allSections.includes(s))
				.map(
					(s) => `
            <li class="list-item" data-section="${s}" style="cursor:move">
              <span>☰</span>
              <span style="flex:1;margin-left:10px">${titles[s] || s}</span>
            </li>
          `,
				)
				.join("")}
        </ul>
        <p style="margin-top:15px;color:var(--text-secondary)">Перетащите секции, чтобы изменить их порядок на сайте.</p>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-primary" data-action="saveSections">💾 Сохранить порядок</button>
      </div>
    `;
	}

	async function fetchAdminJson(url, label) {
		let response;
		try {
			response = await fetch(url);
		} catch (error) {
			console.error(`${label}: network failure`, { url, error });
			throw new Error("Сервер недоступен. Проверьте соединение и попробуйте снова.");
		}

		const body = await response.text();
		let payload;
		try {
			payload = body ? JSON.parse(body) : null;
		} catch (error) {
			console.error(`${label}: invalid JSON response`, { url, status: response.status, body, error });
			throw new Error(`Сервер вернул некорректный ответ (HTTP ${response.status}).`);
		}
		if (!response.ok) {
			console.error(`${label}: HTTP error`, { url, status: response.status, statusText: response.statusText, body: payload });
			const details = payload?.error || payload?.message || response.statusText;
			throw new Error(`Ошибка ${response.status}: ${details || "не удалось выполнить запрос"}`);
		}
		return payload;
	}

	// ============ ANALYTICS ============
	// Данные: data/analytics.json (события, см. сбор на публичной части).
	// Все блоки считаются на клиенте из одного массива событий — смена периода без перезагрузки.
	const AN_NETWORKS = {
		whatsapp: { name: "WhatsApp", color: "#2bb741" },
		telegram: { name: "Telegram", color: "#2aabee" },
		vk: { name: "VK", color: "#0077ff" },
		ok: { name: "OK", color: "#ff7700" },
		max: { name: "MAX", color: "#5533ee" },
		instagram: { name: "Instagram", color: "#c837ab" },
	};
	const AN_LINES = [
		{ key: "total", label: "Всего визитов", color: "#e8a87c", on: true },
		{ key: "desktop", label: "С ПК", color: "#4caf50", on: false },
		{ key: "mobile", label: "С мобильного", color: "#9c27b0", on: false },
		{ key: "ios", label: "iOS", color: "#2196f3", on: false },
		{ key: "android", label: "Android", color: "#ff9800", on: false },
	];
	// Идентификатор блока (используется в имени CSV и при удалении) → название
	const AN_BLOCKS = {
		visits: "Посещаемость сайта",
		funnel: "Воронка конверсии",
		chats: "Клики по чатам",
		channels: "Клики по каналам",
		desserts: "Просмотры десертов",
		portfolio: "Просмотры Портфолио",
		faq: "FAQ",
		reviews: "Просмотры отзывов",
		promo: "Клики по Промо-акции",
	};
	const anState = { events: [], names: {}, period: "month", from: "", to: "", lines: {}, csv: {} };

	async function anLoadData() {
		const data = await fetchAdminJson("/api/admin/analytics-events", "Ошибка загрузки аналитики");
		anState.events = Array.isArray(data?.events) ? data.events : [];
		anState.names = data?.names || { desserts: {}, portfolio: {}, faq: {} };
	}

	const anActions = (block) => `
        <div class="an-actions">
          <button type="button" class="btn btn-secondary" data-an-csv="${block}">⬇️ Скачать CSV</button>
          <button type="button" class="btn btn-danger" data-an-del="${block}">🗑 Удалить статистику</button>
        </div>`;

	async function renderAnalytics() {
		try {
			await anLoadData();
		} catch (err) {
			console.error("Ошибка загрузки аналитики:", err);
			return `<div class="card"><p style="color:var(--danger);padding:20px">Не удалось загрузить аналитику: ${err.message}</p></div>`;
		}
		anState.period = "month";
		anState.from = anState.to = "";
		AN_LINES.forEach((l) => { anState.lines[l.key] = l.on; });

		const periods = [
			["day", "День"], ["week", "Неделя"], ["month", "Месяц"],
			["year", "Год"], ["all", "За всё время"], ["custom", "Настраиваемый период"],
		];
		const listBlock = (block) => `
      <div class="chart-container">
        <h3 class="chart-title">${AN_BLOCKS[block]}</h3>
        <div id="an-list-${block}"></div>
        ${anActions(block)}
      </div>`;
		const counterBlock = (block) => `
      <div class="chart-container">
        <h3 class="chart-title">${AN_BLOCKS[block]}</h3>
        <div class="stats-grid an-single" id="an-counter-${block}"></div>
        ${anActions(block)}
      </div>`;
		setTimeout(initAnalyticsUI, 0);
		return `
      <div class="an-periods card">
        <div class="an-period-btns">
          ${periods.map(([k, t]) => `<button type="button" class="btn btn-secondary an-period-btn${k === "month" ? " active" : ""}" data-an-period="${k}">${t}</button>`).join("")}
        </div>
        <div class="an-custom" id="an-custom" hidden>
          <label>С <input type="date" id="an-from"><span class="an-date-label" id="an-from-label"></span></label>
          <label>По <input type="date" id="an-to"><span class="an-date-label" id="an-to-label"></span></label>
          <div class="an-error" id="an-error" hidden></div>
        </div>
        <div class="an-range" id="an-range"></div>
      </div>

      <div class="chart-container">
        <h3 class="chart-title">${AN_BLOCKS.visits}</h3>
        <div class="stats-grid" id="an-visit-counters"></div>
        <div class="an-toggles" id="an-toggles">
          ${AN_LINES.map((l) => `<label class="an-toggle"><input type="checkbox" data-an-line="${l.key}" ${l.on ? "checked" : ""}><span class="an-dot" style="background:${l.color}"></span>${l.label}</label>`).join("")}
        </div>
        <div class="an-chart" id="an-line-chart"></div>
        ${anActions("visits")}
      </div>

      <div class="chart-container">
        <h3 class="chart-title">${AN_BLOCKS.funnel}</h3>
        <div class="stats-grid" id="an-funnel-counters"></div>
        <div id="an-funnel-bars"></div>
        ${anActions("funnel")}
      </div>

      <div class="an-pies">
        <div class="chart-container"><h3 class="chart-title">${AN_BLOCKS.chats}</h3><div id="an-pie-chat"></div>${anActions("chats")}</div>
        <div class="chart-container"><h3 class="chart-title">${AN_BLOCKS.channels}</h3><div id="an-pie-channel"></div>${anActions("channels")}</div>
      </div>

      ${listBlock("desserts")}
      ${listBlock("portfolio")}
      ${listBlock("faq")}
      ${counterBlock("reviews")}
      ${counterBlock("promo")}
    `;
	}

	const anDayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
	const anFmt = (d) => `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
	const anParse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
	const anEsc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

	// Возвращает { start: Date, end: Date } (включительно, по локальным суткам) или null при ошибке
	function anRange() {
		const today = new Date();
		today.setHours(0, 0, 0, 0);
		const back = (n) => { const d = new Date(today); d.setDate(d.getDate() - n + 1); return d; };
		switch (anState.period) {
			case "day": return { start: today, end: today };
			case "week": return { start: back(7), end: today };
			case "month": return { start: back(30), end: today };
			case "year": return { start: back(365), end: today };
			case "all": {
				const first = anState.events.reduce((m, e) => Math.min(m, e.ts), Infinity);
				const start = isFinite(first) ? new Date(first) : today;
				start.setHours(0, 0, 0, 0);
				return { start, end: today };
			}
			default:
				if (!anState.from || !anState.to) return null;
				return { start: anParse(anState.from), end: anParse(anState.to) };
		}
	}

	function anValidateCustom() {
		const err = document.getElementById("an-error");
		let msg = "";
		if (anState.period === "custom") {
			if (!anState.from || !anState.to) msg = "Выберите обе даты";
			else if (anParse(anState.to) < anParse(anState.from)) msg = "Дата окончания не может быть раньше даты начала";
		}
		err.hidden = !msg;
		err.textContent = msg;
		return !msg;
	}

	function initAnalyticsUI() {
		const root = document.getElementById("an-line-chart");
		if (!root) return;
		const $ = (id) => document.getElementById(id);
		const fromEl = $("an-from");
		const toEl = $("an-to");

		document.querySelectorAll("[data-an-period]").forEach((btn) => {
			btn.addEventListener("click", () => {
				anState.period = btn.dataset.anPeriod;
				document.querySelectorAll("[data-an-period]").forEach((b) => b.classList.toggle("active", b === btn));
				$("an-custom").hidden = anState.period !== "custom";
				anUpdate();
			});
		});
		const onDate = () => {
			anState.from = fromEl.value;
			anState.to = toEl.value;
			toEl.min = fromEl.value || "";
			fromEl.max = toEl.value || "";
			$("an-from-label").textContent = fromEl.value ? anFmt(anParse(fromEl.value)) : "дд.мм.гггг";
			$("an-to-label").textContent = toEl.value ? anFmt(anParse(toEl.value)) : "дд.мм.гггг";
			anUpdate();
		};
		fromEl.addEventListener("change", onDate);
		toEl.addEventListener("change", onDate);
		$("an-from-label").textContent = $("an-to-label").textContent = "дд.мм.гггг";
		document.querySelectorAll("[data-an-line]").forEach((cb) => {
			cb.addEventListener("change", () => {
				anState.lines[cb.dataset.anLine] = cb.checked;
				anUpdate();
			});
		});
		document.querySelectorAll("[data-an-csv]").forEach((btn) =>
			btn.addEventListener("click", () => anExportCsv(btn.dataset.anCsv)));
		document.querySelectorAll("[data-an-del]").forEach((btn) =>
			btn.addEventListener("click", () => anDeleteBlock(btn.dataset.anDel)));
		anUpdate();
	}

	const ANIDS = ["an-visit-counters", "an-funnel-counters", "an-funnel-bars", "an-line-chart", "an-pie-chat", "an-pie-channel",
		"an-list-desserts", "an-list-portfolio", "an-list-faq", "an-counter-reviews", "an-counter-promo"];

	function anUpdate() {
		const ok = anValidateCustom();
		const range = ok ? anRange() : null;
		const rangeEl = document.getElementById("an-range");
		anState.csv = {};
		if (!range) {
			rangeEl.textContent = "";
			ANIDS.forEach((id) => { const el = document.getElementById(id); if (el) el.innerHTML = ""; });
			return;
		}
		rangeEl.textContent = `Период: ${anFmt(range.start)} — ${anFmt(range.end)}`;
		const from = range.start.getTime();
		const endEx = new Date(range.end.getFullYear(), range.end.getMonth(), range.end.getDate() + 1).getTime();
		// События периода, относящиеся к блоку
		const forBlock = (block) => anState.events.filter((e) => e.ts >= from && e.ts < endEx && (e.blocks || []).includes(block));
		anRenderVisits(forBlock("visits"), range);
		anRenderFunnel(forBlock("funnel"));
		anRenderPie("chat", "chats", forBlock("chats"));
		anRenderPie("channel", "channels", forBlock("channels"));
		anRenderNamed("desserts", "dessert_open", forBlock("desserts"), "Десерт");
		anRenderNamed("portfolio", "portfolio_open", forBlock("portfolio"), "Категория");
		anRenderNamed("faq", "faq_open", forBlock("faq"), "Вопрос");
		anRenderCounter("reviews", "reviews_view", forBlock("reviews"), range, "Взаимодействий с каруселью");
		anRenderCounter("promo", "promo_click", forBlock("promo"), range, "Кликов по промо-акции");
	}

	const anCard = (v, l) => `<div class="stat-card"><div class="stat-value">${v}</div><div class="stat-label">${l}</div></div>`;

	function anDaysOf(range, keys) {
		const days = [];
		for (let d = new Date(range.start); d <= range.end; d.setDate(d.getDate() + 1)) {
			const o = { date: new Date(d), key: anDayKey(d) };
			keys.forEach((k) => { o[k] = 0; });
			days.push(o);
		}
		return days;
	}

	function anRenderVisits(evs, range) {
		const visits = evs.filter((e) => e.type === "visit");
		const keys = ["total", "desktop", "mobile", "ios", "android"];
		const counts = Object.fromEntries(keys.map((k) => [k, 0]));
		const days = anDaysOf(range, keys);
		const byKey = Object.fromEntries(days.map((d) => [d.key, d]));
		visits.forEach((v) => {
			const day = byKey[anDayKey(new Date(v.ts))];
			const isMobile = v.device && v.device !== "desktop";
			const bump = (k) => { counts[k]++; if (day) day[k]++; };
			bump("total");
			if (isMobile) bump("mobile"); else bump("desktop");
			if (v.device === "ios") bump("ios");
			if (v.device === "android") bump("android");
		});
		document.getElementById("an-visit-counters").innerHTML =
			anCard(counts.total, "Всего визитов") + anCard(counts.desktop, "С ПК") +
			anCard(counts.mobile, "С мобильного") + anCard(counts.ios, "iOS") + anCard(counts.android, "Android");
		anState.csv.visits = [
			["Дата", "Всего визитов", "С ПК", "С мобильного", "iOS", "Android"],
			...days.map((d) => [anFmt(d.date), d.total, d.desktop, d.mobile, d.ios, d.android]),
		];
		anRenderLine(days);
	}

	function anRenderLine(days) {
		const W = 700, H = 300, L = 40, R = 15, T = 15, B = 30;
		const active = AN_LINES.filter((l) => anState.lines[l.key]);
		const max = Math.max(1, ...active.flatMap((l) => days.map((d) => d[l.key])));
		const niceMax = max <= 5 ? max : Math.ceil(max / 5) * 5;
		const n = days.length;
		const x = (i) => L + (n === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (n - 1));
		const y = (v) => T + (H - T - B) * (1 - v / niceMax);
		let svg = `<svg viewBox="0 0 ${W} ${H}" class="an-svg" role="img" aria-label="График посещаемости">`;
		const ticks = Math.min(niceMax, 5);
		for (let i = 0; i <= ticks; i++) {
			const v = (niceMax * i) / ticks;
			svg += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="an-grid"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="an-axis">${Math.round(v * 10) / 10}</text>`;
		}
		const step = Math.max(1, Math.ceil(n / 8));
		days.forEach((d, i) => {
			if (i % step === 0 || i === n - 1) {
				svg += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" class="an-axis">${String(d.date.getDate()).padStart(2, "0")}.${String(d.date.getMonth() + 1).padStart(2, "0")}</text>`;
			}
		});
		active.forEach((l) => {
			const pts = days.map((d, i) => `${x(i)},${y(d[l.key])}`).join(" ");
			svg += `<polyline points="${pts}" fill="none" stroke="${l.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
			if (n <= 45) days.forEach((d, i) => { svg += `<circle cx="${x(i)}" cy="${y(d[l.key])}" r="3" fill="${l.color}"><title>${anFmt(d.date)} — ${l.label}: ${d[l.key]}</title></circle>`; });
		});
		svg += "</svg>";
		document.getElementById("an-line-chart").innerHTML = svg;
	}

	function anRenderFunnel(evs) {
		const cnt = (t) => evs.filter((e) => e.type === t).length;
		const steps = [cnt("visit"), cnt("catalog_view"), cnt("dessert_open"), cnt("order_click")];
		document.getElementById("an-funnel-counters").innerHTML =
			anCard(steps[0], "Посетители") + anCard(steps[1], "Просмотры каталога") +
			anCard(steps[2], "Открытия десертов") + anCard(steps[3], "Клики «Заказать»");
		const pct = (a, b) => (a > 0 ? Math.round((b / a) * 1000) / 10 : 0);
		const rows = [["Посетители → Каталог", 0], ["Каталог → Десерт", 1], ["Десерт → Заказ", 2]];
		const pcts = rows.map(([, i]) => pct(steps[i], steps[i + 1]));
		document.getElementById("an-funnel-bars").innerHTML = rows.map(([label], k) => `
        <div class="an-bar-row"><div class="an-bar-head"><span>${label}</span><strong>${pcts[k]}%</strong></div>
        <div class="an-bar"><div class="an-bar-fill" style="width:${Math.min(100, pcts[k])}%"></div></div></div>`).join("");
		anState.csv.funnel = [
			["Шаг", "Количество", "Конверсия от предыдущего шага, %"],
			["Посетители", steps[0], ""],
			["Просмотры каталога", steps[1], pcts[0]],
			["Открытия десертов", steps[2], pcts[1]],
			["Клики «Заказать»", steps[3], pcts[2]],
		];
	}

	function anRenderPie(kind, block, evs) {
		const totals = {};
		evs.filter((e) => e.type === "contact_click" && e.kind === kind && e.network !== "phone")
			.forEach((e) => { totals[e.network] = (totals[e.network] || 0) + 1; });
		const items = Object.entries(totals).sort((a, b) => b[1] - a[1])
			.map(([k, v]) => ({ key: k, value: v, name: AN_NETWORKS[k]?.name || k, color: AN_NETWORKS[k]?.color || "#999" }));
		const sum = items.reduce((s, i) => s + i.value, 0);
		anState.csv[block] = [["Соцсеть", "Клики"], ...items.map((i) => [i.name, i.value]), ["Всего", sum]];
		const box = document.getElementById(`an-pie-${kind}`);
		if (!sum) { box.innerHTML = `<p class="an-empty">Нет данных за период</p>`; return; }

		const list = `<ul class="an-legend">${items.map((i) => `<li><span class="an-dot" style="background:${i.color}"></span><span class="an-legend-name">${i.name}</span><strong>${i.value}</strong></li>`).join("")}
      <li class="an-legend-total"><span class="an-legend-name">Всего</span><strong>${sum}</strong></li></ul>`;
		const R = 90, C = 100;
		let svg = `<svg viewBox="0 0 200 200" class="an-svg an-pie" role="img" aria-label="Диаграмма кликов">`;
		if (items.length === 1) {
			svg += `<circle cx="${C}" cy="${C}" r="${R}" fill="${items[0].color}"><title>${items[0].name}: ${items[0].value}</title></circle>`;
		} else {
			let a0 = -Math.PI / 2;
			items.forEach((i) => {
				const a1 = a0 + (i.value / sum) * 2 * Math.PI;
				const large = a1 - a0 > Math.PI ? 1 : 0;
				const p = (a) => `${C + R * Math.cos(a)} ${C + R * Math.sin(a)}`;
				svg += `<path d="M${C} ${C} L${p(a0)} A${R} ${R} 0 ${large} 1 ${p(a1)} Z" fill="${i.color}" stroke="#fff" stroke-width="1.5"><title>${i.name}: ${i.value} (${Math.round((i.value / sum) * 100)}%)</title></path>`;
				a0 = a1;
			});
		}
		svg += "</svg>";
		box.innerHTML = `<div class="an-pie-wrap">${list}${svg}</div>`;
	}

	// Списки «название — число открытий». Статистика хранится по id, название берётся из текущего контента;
	// если записи в контенте уже нет — показываем сохранённое в событии название с пометкой.
	function anRenderNamed(block, type, evs, colTitle) {
		const current = anState.names[block] || {};
		const map = new Map();
		evs.filter((e) => e.type === type).forEach((e) => {
			const key = e.id ?? "";
			const rec = map.get(key) || { id: key, count: 0, label: "" };
			rec.count++;
			if (e.label) rec.label = e.label;
			map.set(key, rec);
		});
		const rows = [...map.values()].map((r) => {
			const exists = Object.prototype.hasOwnProperty.call(current, r.id);
			return { ...r, exists, name: exists ? current[r.id] : r.label || r.id || "(без названия)" };
		}).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ru"));
		const box = document.getElementById(`an-list-${block}`);
		anState.csv[block] = [
			["ID", colTitle, "Открытий", "Статус"],
			...rows.map((r) => [r.id, r.name, r.count, r.exists ? "" : "удалён из каталога"]),
		];
		if (!rows.length) { box.innerHTML = `<p class="an-empty">Нет данных за период</p>`; return; }
		const gone = block === "desserts" ? "удалён из каталога" : "удалено";
		box.innerHTML = `<ul class="an-legend an-named">${rows.map((r) =>
			`<li class="${r.exists ? "" : "an-removed"}"><span class="an-legend-name">${anEsc(r.name)}${r.exists ? "" : ` <em>(${gone})</em>`}</span><strong>${r.count}</strong></li>`).join("")}</ul>`;
		if (!rows.every((r) => r.exists)) anState.csv[block].forEach((row, i) => { if (i && row[3]) row[3] = gone; });
	}

	function anRenderCounter(block, type, evs, range, label) {
		const total = evs.filter((e) => e.type === type).length;
		document.getElementById(`an-counter-${block}`).innerHTML = anCard(total, label);
		const days = anDaysOf(range, ["count"]);
		const byKey = Object.fromEntries(days.map((d) => [d.key, d]));
		evs.filter((e) => e.type === type).forEach((e) => { const d = byKey[anDayKey(new Date(e.ts))]; if (d) d.count++; });
		anState.csv[block] = [["Дата", label], ...days.map((d) => [anFmt(d.date), d.count]), ["Всего", total]];
	}

	// ---- CSV: UTF-8 с BOM, разделитель «;» (корректно открывается в Excel на Windows) ----
	function anExportCsv(block) {
		try {
			const range = anValidateCustom() ? anRange() : null;
			const rows = anState.csv[block];
			if (!range || !rows) throw new Error("выберите корректный период");
			const cell = (v) => {
				let s = String(v ?? "");
				if (/^[=+\-@\t\r]/.test(s) && isNaN(Number(s))) s = "'" + s; // защита от формул Excel
				return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
			};
			const csv = "\uFEFF" + rows.map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
			const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
			const a = document.createElement("a");
			a.href = URL.createObjectURL(blob);
			a.download = `analytics_${block}_${anDayKey(range.start)}_${anDayKey(range.end)}.csv`;
			document.body.appendChild(a);
			a.click();
			a.remove();
			setTimeout(() => URL.revokeObjectURL(a.href), 1000);
		} catch (err) {
			console.error("Ошибка экспорта CSV:", err);
			showToast(`Не удалось скачать CSV: ${err.message}`, "error");
		}
	}

	// ---- Удаление статистики блока за выбранный период ----
	async function anDeleteBlock(block) {
		const range = anValidateCustom() ? anRange() : null;
		if (!range) {
			showToast("Сначала выберите корректный период", "error");
			return;
		}
		const all = anState.period === "all";
		const periodText = all ? "за всё время" : `за период ${anFmt(range.start)} — ${anFmt(range.end)}`;
		if (!confirm(`Удалить статистику блока «${AN_BLOCKS[block]}» ${periodText}?\n\nДанные будут стёрты безвозвратно. Это действие необратимо.`)) return;
		const body = { block };
		if (!all) {
			body.from = range.start.getTime();
			body.to = new Date(range.end.getFullYear(), range.end.getMonth(), range.end.getDate() + 1).getTime();
		}
		try {
			const res = await fetch("/api/admin/analytics-delete", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(body),
			});
			const payload = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(payload.error || `ошибка ${res.status}`);
			await anLoadData();
			anUpdate();
			showToast(`Статистика удалена (записей: ${payload.removed})`);
		} catch (err) {
			console.error("Ошибка удаления статистики:", err);
			showToast(`Не удалось удалить статистику: ${err.message}`, "error");
		}
	}

	// ============ BACKUPS ============
	async function renderBackups() {
		let backups = [];
		try {
			const raw = await fetchAdminJson("/api/backup/list", "Ошибка загрузки списка бэкапов");
			// Список формируется на сервере по фактическим ZIP на диске.
			// Здесь только защитная нормализация: пропускаем записи без имени,
			// чтобы в разметке не появилось кнопок «Скачать» в никуда.
			backups = (Array.isArray(raw) ? raw : []).filter(
				(b) => b && typeof b.name === "string" && b.name.endsWith(".zip"),
			);
		} catch (err) {
			console.error("Ошибка загрузки списка бэкапов:", err);
			return `<div class="card"><p style="color:var(--danger);padding:20px">Не удалось загрузить список бэкапов: ${err.message}</p></div>`;
		}

		return `
      <div class="card">
        <h3 class="card-title">Резервное копирование</h3>
        <p style="color: var(--text-secondary); margin-bottom: 15px;">Автоматический бэкап: каждое воскресенье в 3:00. Хранится до 4 последних копий.</p>
        <button class="btn btn-primary" style="margin-bottom:20px" data-action="createBackup">💾 Создать бэкап</button>
        
        <div id="backups-list">
          ${backups.length === 0 ? '<p style="color:var(--text-secondary)">Нет сохранённых бэкапов</p>' : ""}
          ${backups
				.map(
					(b) => `
            <div class="backup-item">
              <div class="backup-info">
                <span class="backup-name">${b.name}</span>
                <span class="backup-size">${(b.size / (1024 * 1024)).toFixed(2)} MB</span>
                <span class="backup-date">${new Date(b.date).toLocaleString()}</span>
              </div>
              <div class="list-item-actions">
                <a href="/api/backup/download/${b.name}" class="btn btn-sm btn-secondary">Скачать</a>
              </div>
            </div>
          `,
				)
				.join("")}
        </div>
      </div>
    `;
	}

	// ============ ОБРАБОТКА СОБЫТИЙ ============
	async function handleDelegatedClick(e) {
		const action = e.target.dataset.action;
		if (!action) return;

		switch (action) {
			case "save":
				if (!validateColorFields(e.target.dataset.type)) break;
				await saveData(e.target.dataset.type);
				break;
			case "deletePromoBackground":
				await deleteImage("promoBackgroundImage", "promo-bg-preview");
				e.target.hidden = true;
				break;
			case "deleteHeroBackground":
				await deleteHeroBackground();
				break;
			case "addPromoPhotos":
				document.getElementById("promo-photos-input")?.click();
				break;
			case "deletePromoPhoto":
				await deletePromoPhoto(e.target.dataset.photo);
				break;
			case "saveSections":
				await saveSectionsOrder();
				break;
			case "addCategory":
				await addCategory();
				break;
			case "clearCatalogSearch":
				clearCatalogSearch();
				break;
			case "saveCategoryName":
				await saveCategoryName(e.target.dataset.id);
				break;
			case "deleteCategory":
				await deleteCategory(e.target.dataset.id);
				break;
			case "addDessert":
				showDessertModal(null, e.target.dataset.cat);
				break;
			case "toggleDesserts":
				toggleDesserts(e.target.dataset.cat);
				break;
			case "editDessert": {
				const dessert = findDessert(e.target.dataset.id);
				if (dessert) showDessertModal(dessert, e.target.dataset.cat);
				break;
			}
			case "deleteDessert":
				await deleteDessert(e.target.dataset.id);
				break;
			case "addPortfolioCategory":
				await addPortfolioCategory();
				break;
			case "deletePortfolioCategory":
				await deletePortfolioCategory(e.target.dataset.id);
				break;
			case "addPortfolioPhoto": {
				document.getElementById("portfolio-photo-input")?.remove();
				const inp = document.createElement("input");
				inp.type = "file";
				inp.id = "portfolio-photo-input";
				inp.accept = "image/*";
				inp.multiple = true;
				inp.dataset.cat = e.target.dataset.cat;
				inp.onchange = () => uploadPortfolioPhoto(inp);
				inp.click();
				break;
			}
			case "deletePortfolioPhoto":
				await deletePortfolioPhoto(e.target.dataset.cat, e.target.dataset.photo);
				break;
			case "setPortfolioCover":
				await setPortfolioCover(e.target.dataset.cat, e.target.dataset.photo);
				break;
			case "togglePhotosGrid":
				togglePhotosGrid(e.target.dataset.cat);
				break;
			case "savePortfolioSettings":
				await savePortfolioSettings();
				break;
			case "savePortfolioCategoryName":
				await savePortfolioCategoryName(e.target.dataset.id);
				break;
			case "addFAQ":
				showFAQModal(null);
				break;
			case "editFAQ":
				showFAQModal(data.faq[e.target.dataset.index], e.target.dataset.index);
				break;
			case "toggleFAQVisibility":
				await toggleFAQVisibility(e.target.dataset.index);
				break;
			case "saveFAQSettings":
				await saveFAQSettings();
				break;
			case "deleteFAQ":
				await deleteFAQ(e.target.dataset.index);
				break;
			case "addReview":
				showReviewModal(null);
				break;
			case "editReview":
				showReviewModal(
					data.reviews[e.target.dataset.index],
					e.target.dataset.index,
				);
				break;
			case "saveReviewsSettings":
				await saveReviewsSettings();
				break;
			case "saveCatalogTitle":
				await saveSectionTitle("catalogTitle");
				break;
			case "savePromoTitle":
				await saveSectionTitle("promoTitle");
				break;
			case "deleteReview":
				await deleteReview(e.target.dataset.index);
				break;
			case "createBackup":
				await createBackup();
				break;
		}
	}

	function handleDelegatedChange(e) {
		// Обработка загрузки изображений
		const inputs = {
			"logo-input": { field: "logoImage", preview: "logo-preview" },
			"hero-bg-input": {
				field: "heroBackgroundImage",
				preview: "hero-bg-preview",
			},
			"promo-bg-input": {
				field: "promoBackgroundImage",
				preview: "promo-bg-preview",
			},
			"about-photo-input": {
				field: "aboutPhoto",
				preview: "about-photo-preview",
			},
		};

		const config = inputs[e.target.id];
		if (config) {
			if (e.target.id === "about-photo-input") {
				openAboutPhotoCrop(e.target.files[0]);
				e.target.value = "";
			} else {
				uploadImage(e.target.files[0], config.field, config.preview);
			}
		}
		if (e.target.id === "promo-photos-input") uploadPromoPhotos(e.target.files);

		// Переключатель публикации десерта в общем списке каталога
		if (e.target.matches('[data-action="toggleDessertVisibility"]')) {
			toggleDessertVisibility(e.target.dataset.id, e.target.checked, e.target);
		}
	}

	// Публикация/скрытие десерта прямо из списка каталога.
	// Слайдер заменяет кнопку «Открыть на витрине».
	async function toggleDessertVisibility(id, checked, inputEl) {
		const dessert = findDessert(id);
		if (!dessert) return;
		dessert.isAvailable = !!checked;
		const item = inputEl?.closest(".dessert-item");
		const toggleLabel = inputEl?.closest(".dessert-visibility-toggle");
		if (toggleLabel) {
			toggleLabel.title = checked ? "Скрыть на сайте" : "Опубликовать на сайте";
		}
		if (item) {
			item.classList.toggle("dessert-unavailable", !checked && !dessert.isArchived);
			const badge = item.querySelector(".dessert-item-name .badge-status");
			if (badge) badge.outerHTML = dessertStatusBadge(dessert);
		}
		await saveCatalogOnly();
	}

	let aboutPhotoCropper = null;
	let aboutPhotoCropObjectUrl = null;

	function openAboutPhotoCrop(file) {
		if (!file) return;
		if (!window.Cropper) {
			showToast("Не удалось загрузить инструмент обрезки. Обновите страницу и попробуйте снова.", "error");
			return;
		}

		const modal = document.getElementById("about-crop-modal");
		const image = document.getElementById("about-crop-image");
		if (!modal || !image) return;

		if (aboutPhotoCropper) aboutPhotoCropper.destroy();
		if (aboutPhotoCropObjectUrl) URL.revokeObjectURL(aboutPhotoCropObjectUrl);
		aboutPhotoCropObjectUrl = URL.createObjectURL(file);
		image.src = aboutPhotoCropObjectUrl;
		modal.hidden = false;

		image.onload = () => {
			aboutPhotoCropper = new Cropper(image, {
				aspectRatio: 3 / 4,
				viewMode: 1,
				autoCropArea: 0.9,
				responsive: true,
				background: false,
				movable: true,
				zoomable: true,
				rotatable: false,
				scalable: false,
			});
		};
	}

	function closeAboutPhotoCrop() {
		const modal = document.getElementById("about-crop-modal");
		if (aboutPhotoCropper) {
			aboutPhotoCropper.destroy();
			aboutPhotoCropper = null;
		}
		if (aboutPhotoCropObjectUrl) {
			URL.revokeObjectURL(aboutPhotoCropObjectUrl);
			aboutPhotoCropObjectUrl = null;
		}
		if (modal) modal.hidden = true;
	}

	async function saveAboutPhotoCrop() {
		if (!aboutPhotoCropper) return;
		const canvas = aboutPhotoCropper.getCroppedCanvas({
			width: 900,
			height: 1200,
			imageSmoothingEnabled: true,
			imageSmoothingQuality: "high",
		});
		if (!canvas) {
			showToast("Не удалось обрезать фото", "error");
			return;
		}

		const file = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
		if (!file) {
			showToast("Не удалось подготовить фото", "error");
			return;
		}
		const preview = document.getElementById("about-photo-preview");
		const oldPath = document.querySelector('[name="aboutPhoto"]')?.value;
		const formData = new FormData();
		formData.append("file", file, "about-photo.jpg");
		formData.append("folder", "about");
		if (oldPath) formData.append("oldPath", oldPath);

		try {
			const response = await fetch("/api/admin/upload", { method: "POST", body: formData });
			const result = await response.json();
			if (!response.ok || !result.url) throw new Error(result.error || "upload failed");
			document.querySelector('[name="aboutPhoto"]').value = result.url;
			if (preview) {
				preview.src = result.url;
				preview.classList.remove("hidden");
			}
			closeAboutPhotoCrop();
			showToast("Фото обрезано и загружено");
		} catch (error) {
			console.error("About photo upload failed:", error);
			showToast("Ошибка загрузки фото", "error");
		}
	}

	async function handleDelegatedSubmit(e) {
		e.preventDefault();
	}

	// ============ FAQ HELPERS ============
	async function saveFAQSettings() {
		const title =
			document.getElementById("faq-title")?.value || "Частые вопросы";
		data.faqTitle = title;

		const res = await fetch("/api/admin/faq-settings", {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ faqTitle: title }),
		});
		if (res.ok) {
			await loadData();
			showToast("Настройки сохранены!");
		} else {
			showToast("Ошибка сохранения", "error");
		}
	}

	async function toggleFAQVisibility(index) {
		const item = data.faq[index];
		if (!item) return;

		item.isVisible = item.isVisible === false ? true : false;

		const res = await fetch("/api/admin/faq", {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(data.faq),
		});

		if (res.ok) {
			// Update UI without full re-render
			const itemEl = document.querySelector(
				`.faq-item-admin[data-index="${index}"]`,
			);
			if (itemEl) {
				itemEl.classList.toggle("faq-hidden", item.isVisible === false);
			}
		} else {
			showToast("Ошибка сохранения", "error");
		}
	}

	// ============ SECTION TITLES ============
	async function saveSectionTitle(fieldName) {
		const input = document.querySelector(`[name='${fieldName}']`);
		if (!input) return;

		const title = input.value || fieldName;
		data[fieldName] = title;

		const res = await fetch("/api/admin/section-titles", {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ [fieldName]: title }),
		});

		if (res.ok) {
			await loadData();
			showToast("Заголовок сохранён!");
		} else {
			showToast("Ошибка сохранения", "error");
		}
	}

	// ============ REVIEWS HELPERS ============
	async function saveReviewsSettings() {
		const title = document.getElementById("reviews-title")?.value || "Отзывы";
		const visible = document.getElementById("reviews-visible")?.checked ?? true;
		data.reviewsTitle = title;
		data.reviewsVisible = visible;

		const res = await fetch("/api/admin/reviews-settings", {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ reviewsTitle: title, reviewsVisible: visible }),
		});
		if (res.ok) {
			await loadData();
			showToast("Настройки сохранены!");
		} else {
			showToast("Ошибка сохранения", "error");
		}
	}

	window.toggleReviewVisibility = async (index) => {
		const item = data.reviews[index];
		if (!item) return;

		const checkbox = document.querySelector(
			`.review-item-admin[data-index="${index}"] input[type="checkbox"]`,
		);
		if (!checkbox) return;

		item.isVisible = checkbox.checked;

		const res = await fetch("/api/admin/reviews", {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(data.reviews),
		});

		if (res.ok) {
			await loadData();
			await renderSection("reviews");
		} else {
			showToast("Ошибка сохранения", "error");
		}
	};

	// ============ СОХРАНЕНИЕ ============
	async function saveData(type) {
		const content = document.getElementById("content");
		let payload = {};

		switch (type) {
			case "settings":
				payload = {
					siteName: content.querySelector('[name="siteName"]')?.value,
					confectionerName: content.querySelector('[name="confectionerName"]')
						?.value,
					orderButtonText: content.querySelector('[name="orderButtonText"]')
						?.value,
					contactButtonText: content.querySelector('[name="contactButtonText"]')
						?.value,
					contacts: {
						phone: content.querySelector('[name="phone"]')?.value,
						email: content.querySelector('[name="email"]')?.value,
						address: content.querySelector('[name="address"]')?.value,
					},
					socialLinks: {
						whatsapp: content.querySelector('[name="chat_whatsapp"]')?.value,
						telegram: content.querySelector('[name="chat_telegram"]')?.value,
						instagram: content.querySelector('[name="chat_instagram"]')?.value,
						vk: content.querySelector('[name="chat_vk"]')?.value,
						max: content.querySelector('[name="chat_max"]')?.value,
					},
					chats: {
						whatsapp: content.querySelector('[name="chat_whatsapp"]')?.value,
						telegram: content.querySelector('[name="chat_telegram"]')?.value,
						instagram: content.querySelector('[name="chat_instagram"]')?.value,
						vk: content.querySelector('[name="chat_vk"]')?.value,
						max: content.querySelector('[name="chat_max"]')?.value,
						ok: content.querySelector('[name="chat_ok"]')?.value,
					},
					channels: {
						whatsapp: content.querySelector('[name="channel_whatsapp"]')?.value,
						telegram: content.querySelector('[name="channel_telegram"]')?.value,
						instagram: content.querySelector('[name="channel_instagram"]')
							?.value,
						vk: content.querySelector('[name="channel_vk"]')?.value,
						max: content.querySelector('[name="channel_max"]')?.value,
						ok: content.querySelector('[name="channel_ok"]')?.value,
					},
					deliveryInfo: content.querySelector('[name="deliveryInfo"]')?.value,
					copyright: content.querySelector('[name="copyright"]')?.value,
					logoImage: content.querySelector('[name="logoImage"]')?.value,
					colorScheme: {
						primary: content.querySelector('[name="primary"]')?.value,
						primaryHover: content.querySelector('[name="primaryHover"]')?.value,
						bg: content.querySelector('[name="bg"]')?.value,
						text: content.querySelector('[name="text"]')?.value,
						cardBg: content.querySelector('[name="cardBg"]')?.value,
					},
					colorPresets: getColorPresets(),
				};
				break;

			case "hero":
				payload = {
					title: content.querySelector('[name="heroTitle"]')?.value,
					subtitle: content.querySelector('[name="heroSubtitle"]')?.value,
					buttonText: content.querySelector('[name="heroButtonText"]')?.value,
					backgroundImage: content.querySelector('[name="heroBackgroundImage"]')
						?.value,
					gradientSettings: {
						enabled: content.querySelector('[name="gradientEnabled"]')?.checked,
						startColor: content.querySelector('[name="gradientStartColor"]')
							?.value,
						endColor: content.querySelector('[name="gradientEndColor"]')?.value,
						opacity: Number.isFinite(parseFloat(content.querySelector('[name="gradientOpacity"]')?.value))
							? parseFloat(content.querySelector('[name="gradientOpacity"]')?.value)
							: 0.5,
					},
				};
				break;

			case "promo":
				payload = {
					enabled: content.querySelector('[name="promoEnabled"]')?.checked,
					title: content.querySelector('[name="promoTitle"]')?.value,
					text: content.querySelector('[name="promoText"]')?.value,
					buttonText: content.querySelector('[name="promoButtonText"]')?.value,
					backgroundImage: content.querySelector(
						'[name="promoBackgroundImage"]',
					)?.value,
					backgroundColor: content.querySelector('[name="backgroundColor"]')?.value || "#e8a87c",
					textColor: content.querySelector('[name="textColor"]')?.value || "#333333",
					images: [...(data.promo?.images || [])],
				};
				break;

			case "about": {
				const aboutTitle =
					content.querySelector('[name="aboutTitle"]')?.value || "Обо мне";
				payload = {
					text: content.querySelector('[name="aboutText"]')?.value,
					channelCaption: content.querySelector('[name="channelCaption"]')
						?.value,
					photo: content.querySelector('[name="aboutPhoto"]')?.value,
				};
				// Сохраняем aboutTitle отдельным запросом
				await fetch("/api/admin/about-settings", {
					method: "PUT",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ aboutTitle }),
				});
				break;
			}
		}

		try {
			const res = await fetch(`/api/admin/${type}`, {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(payload),
			});

			if (res.ok) {
				showToast("Сохранено!");
				await loadData();
			} else {
				showToast("Ошибка сохранения", "error");
			}
		} catch {
			showToast("Ошибка сохранения", "error");
		}
	}

	// ============ CATALOG CRUD ============
	async function addCategory() {
		const name = prompt("Название категории:");
		if (!name) return;

		const newCat = {
			id: "cat" + Date.now(),
			name,
			order: data.catalog.length,
			isVisible: true,
			desserts: [],
		};

		data.catalog.push(newCat);
		await saveAndRender();
	}

	window.toggleDesserts = (catId) => {
		const list = document.querySelector(`.desserts-list[data-category-id="${catId}"]`);
		const btn = document.querySelector(`.btn-toggle-desserts[data-cat="${catId}"]`);
		if (!list || !btn) return;

		const isExpanded = list.classList.contains("expanded");
		list.classList.toggle("expanded");
		const items = list.querySelectorAll(".dessert-item");
		btn.textContent = isExpanded
			? `Показать все десерты (${items.length})`
			: "Свернуть";
	};

	async function saveCategoryName(id) {
		const input = document.querySelector(`[name="catName_${id}"]`);
		if (!input) return;
		const cat = data.catalog.find((c) => c.id === id);
		if (cat) {
			cat.name = input.value;
			await saveAndRender();
			showToast("Название сохранено!");
		}
	}

	window.saveCategoryVisibility = async (id) => {
		const checkbox = document.querySelector(`[name="catVisible_${id}"]`);
		if (!checkbox) return;
		const cat = data.catalog.find((c) => c.id === id);
		if (cat) {
			cat.isVisible = checkbox.checked;
			await saveCatalogOnly();
		}
	};

	async function saveCatalogOnly() {
		const res = await fetch("/api/admin/catalog", {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(data.catalog),
		});

		if (!res.ok) {
			console.error("Save catalog error:", res.status);
			showToast("Ошибка сохранения", "error");
			return;
		}

		await loadData();
		await renderSection("catalog");
		setTimeout(initSortable, 100);
	}

	async function deleteCategory(id) {
		if (!confirm("Удалить категорию со всеми десертами и фотографиями?"))
			return;
		const cat = data.catalog.find((c) => c.id === id);
		if (cat) {
			// Удаляем все фотографии десертов с диска
			for (const dessert of cat.desserts || []) {
				if (dessert.image) {
					await deleteFileFromDisk(dessert.image);
				}
				for (const photo of dessert.photos || []) {
					await deleteFileFromDisk(photo);
				}
			}
		}
		data.catalog = data.catalog.filter((c) => c.id !== id);
		await saveAndRender();
	}

	async function deleteFileFromDisk(path) {
		if (!path) return;
		try {
			await fetch("/api/admin/file", {
				method: "DELETE",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ path }),
			});
		} catch (err) {
			console.error("Error deleting file:", err);
		}
	}

	function findDessert(id) {
		for (const cat of data.catalog) {
			const d = cat.desserts.find((d) => d.id === id);
			if (d) return d;
		}
		return null;
	}

	// ============ СТАТУС ДЕСЕРТА НА ВИТРИНЕ ============
	// Человекочитаемый статус: Опубликован / Скрыт / В архиве
	function dessertStatus(dessert) {
		if (dessert?.isArchived) return { key: "archived", label: "В архиве" };
		if (dessert?.isAvailable === false) return { key: "hidden", label: "Скрыт" };
		return { key: "published", label: "Опубликован" };
	}

	function dessertStatusBadge(dessert) {
		const { key, label } = dessertStatus(dessert);
		return `<span class="badge-status badge-status--${key}">${label}</span>`;
	}

	// Затемнение и зачёркивание карточки для неопубликованных
	function dessertListItemClass(dessert) {
		const { key } = dessertStatus(dessert);
		if (key === "archived") return "dessert-archived";
		return key === "hidden" ? "dessert-unavailable" : "";
	}

	// Глобальное состояние для текущего редактируемого десерта
	let currentDessertPhotos = [];
	let originalDessert = null; // Ссылка на оригинальный десерт для сохранения order и других полей

	// Вспомогательные функции для работы с фотографиями десерта.
	// Объявлены на уровне модуля, чтобы глобальный обработчик onclick
	// window.deleteCurrentDessertPhoto имел к ним доступ вне замыкания модалки.
	function getCurrentPhotos() {
		// Всегда возвращаем копию глобальной переменной как источник истины
		const result = [...currentDessertPhotos];

		// Опционально синхронизируем с DOM если поле существует и валидно
		try {
			const field = document.getElementById("dessert-photos-field");
			const val = field?.value;
			if (val && typeof val === "string" && val.trim().length >= 2) {
				const parsed = JSON.parse(val);
				if (Array.isArray(parsed)) {
					// Если DOM содержит валидный массив, используем его и синхронизируем
					currentDessertPhotos = [...parsed];
					return [...parsed];
				}
			}
		} catch {
			// Игнорируем ошибки парсинга, используем глобальную переменную
		}

		return result;
	}

	function setCurrentPhotos(photos) {
		// Обновляем глобальную переменную
		currentDessertPhotos = [...photos];
		// Обновляем DOM поле - ВСЕГДА записываем валидный JSON
		const field = document.getElementById("dessert-photos-field");
		if (field) {
			field.value = JSON.stringify([...photos]);
		}
	}

	function initPhotosSortable() {
		const grid = document.getElementById("dessert-photos-grid");
		if (!grid || typeof Sortable === "undefined") return;

		// Удаляем предыдущий экземпляр Sortable если есть
		if (grid._sortable) {
			grid._sortable.destroy();
		}

		grid._sortable = new Sortable(grid, {
			animation: 150,
			ghostClass: "sortable-ghost",
			draggable: ".photo-item",
			// Кнопка «×» внутри карточки: клик не должен становиться перетаскиванием
			filter: "button, a, input, label, select, textarea",
			preventOnFilter: false,
			onEnd: (evt) => {
				// Реального перемещения не было — пропускаем сохранение
				if (evt.oldIndex === evt.newIndex) return;
				const items = [...grid.querySelectorAll(".photo-item")];

				// Получаем фото из data-photo атрибутов
				const reordered = items
					.map((item) => {
						const encoded = item.dataset.photo;
						return encoded ? decodeURIComponent(encoded) : null;
					})
					.filter(Boolean);

				setCurrentPhotos(reordered);
				renderDessertPhotos(reordered);
				initPhotosSortable(); // Пересоздаём после рендера
			},
		});
	}

	function showDessertModal(dessert = null, catId) {
		const isEdit = !!dessert;
		// Инициализируем глобальное состояние
		currentDessertPhotos = Array.isArray(dessert?.photos)
			? [...dessert.photos]
			: [];
		originalDessert = dessert || null;

		const photosJson = JSON.stringify(currentDessertPhotos);
		const dessertId = dessert?.id || "";

		const html = `
      <div class="modal-overlay active" id="dessert-modal">
        <div class="modal-content" style="max-width:600px;max-height:90vh;overflow-y:auto">
          <div class="modal-header">
            <h3 class="modal-title">${isEdit ? "Редактировать" : "Новый"} десерт</h3>
            <button class="modal-close" onclick="closeModal()">×</button>
          </div>
          <form id="dessert-form">
            <div class="form-group">
              <label>Название</label>
              <input type="text" name="name" value="${dessert?.name || ""}" required>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>Цена</label>
                <input type="number" name="price" value="${dessert?.price || 0}" required>
              </div>
              <div class="form-group">
                <label>Ед. измерения</label>
                <input type="text" name="unit" value="${dessert?.unit || ""}" placeholder="₽/кг, ₽/шт">
              </div>
              <div class="form-group">
                <label>Старая цена</label>
                <input type="number" name="oldPrice" value="${dessert?.oldPrice || ""}">
              </div>
            </div>
            <div class="form-group">
              <label>Примечание к цене</label>
              <input type="text" name="priceNote" value="${dessert?.priceNote || ""}" placeholder="например: Цена за 1 кг">
            </div>
            <div class="form-group">
              <label>Краткое описание</label>
              <textarea name="shortDescription" rows="2" placeholder="Показывается в карточке товара">${dessert?.shortDescription || ""}</textarea>
            </div>
            <div class="form-group">
              <label>Полное описание</label>
              <textarea name="fullDescription" rows="3" placeholder="Показывается при раскрытии товара">${dessert?.fullDescription || dessert?.description || ""}</textarea>
            </div>
            <input type="hidden" name="isAvailable" value="${dessert?.isAvailable !== false ? "1" : "0"}">
			<div class="form-group">
				<label>Фотографии (главное фото — первое)</label>
				<div id="dessert-photos-grid" class="photos-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(80px,1fr));gap:10px;margin-bottom:10px">
					${currentDessertPhotos.length > 0
				? currentDessertPhotos
					.map(
						(photo, i) => `
                  <div class="photo-item" data-index="${i}" data-photo="${encodeURIComponent(photo)}" style="position:relative">
                    <img src="${photo}" style="width:80px;height:80px;object-fit:cover;border-radius:8px">
                    <button type="button" class="btn btn-danger btn-sm" style="position:absolute;top:2px;right:2px;padding:2px 6px" onclick="deleteCurrentDessertPhoto(${i})">×</button>
                    ${i === 0 ? '<span style="position:absolute;bottom:2px;left:2px;font-size:10px;background:rgba(0,0,0,0.6);color:#fff;padding:1px 4px;border-radius:3px">👑</span>' : ""}
                  </div>
                `,
					)
					.join("")
				: '<div style="color:#888;font-size:12px;padding:10px">Нет фотографий</div>'
			}
              </div>
              <input type="file" id="dessert-photos-input" accept="image/*" multiple style="display:none">
              <button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('dessert-photos-input').click()">+ Добавить фото</button>
              <p class="hint-text">💡 Можно выбрать несколько фото. За раз можно загрузить до 50 фото, размер каждого — не более 15 МБ</p>
              <input type="hidden" name="photos" id="dessert-photos-field" value="${photosJson}">
              <input type="hidden" name="originalPhotos" value="${photosJson}">
            </div>
            <input type="hidden" name="catId" value="${catId}">
            <input type="hidden" name="id" value="${dessertId}">
            <div class="form-actions dessert-form-actions">
              <button type="button" class="btn btn-secondary" id="dessert-preview-btn">Предпросмотр</button>
              <button type="submit" class="btn btn-primary dessert-save-btn">Сохранить</button>
              <button type="button" class="btn btn-secondary" onclick="closeModal()">Отмена</button>
            </div>
          </form>
        </div>
      </div>
    `;

		document.body.insertAdjacentHTML("beforeend", html);

		// Локальный предпросмотр карточки: используем значения формы, ничего не публикуя
		const previewBtn = document.getElementById("dessert-preview-btn");
		previewBtn?.addEventListener("click", () => {
			const photos = getCurrentPhotos();
			const draft = {
				name: document.querySelector('#dessert-form [name="name"]')?.value || "",
				shortDescription: document.querySelector('#dessert-form [name="shortDescription"]')?.value || "",
				fullDescription: document.querySelector('#dessert-form [name="fullDescription"]')?.value || "",
				priceNote: document.querySelector('#dessert-form [name="priceNote"]')?.value || "",
				price: document.querySelector('#dessert-form [name="price"]')?.value || "",
				oldPrice: document.querySelector('#dessert-form [name="oldPrice"]')?.value || "",
				unit: document.querySelector('#dessert-form [name="unit"]')?.value || "",
				image: photos[0] || "",
				photos: photos,
			};
			showDessertPreview(draft);
		});

		// Множественная загрузка фотографий
		document
			.getElementById("dessert-photos-input")
			?.addEventListener("change", async (e) => {
				const files = Array.from(e.target.files);
				if (!files.length) return;

				const currentPhotos = getCurrentPhotos();

				for (const file of files) {
					try {
						const formData = new FormData();
						formData.append("file", file);
						formData.append("folder", "desserts");

						const res = await fetch("/api/admin/upload", {
							method: "POST",
							body: formData,
						});
						const json = await res.json();

						if (json.url) {
							currentPhotos.push(json.url);
						}
					} catch (err) {
						console.error("Upload error:", err);
					}
				}

				// Обновляем скрытое поле и UI
				setCurrentPhotos(currentPhotos);
				renderDessertPhotos(currentPhotos);
				initPhotosSortable();
			});

		// Инициализация перетаскивания фотографий
		initPhotosSortable();


		document
			.getElementById("dessert-form")
			.addEventListener("submit", async (e) => {
				e.preventDefault();
				const fd = new FormData(e.target);
				const id = fd.get("id");
				const catId = fd.get("catId");

				// Используем getCurrentPhotos как надёжный источник
				const photos = getCurrentPhotos();

				const payload = {
					name: fd.get("name"),
					shortDescription: fd.get("shortDescription"),
					fullDescription: fd.get("fullDescription"),
					price: parseInt(fd.get("price")),
					oldPrice: fd.get("oldPrice") ? parseInt(fd.get("oldPrice")) : null,
					unit: fd.get("unit"),
					priceNote: fd.get("priceNote"),
					image: photos[0] || "",
					isAvailable: fd.get("isAvailable") !== "0",
					photos: photos,
					categoryId: catId,
					slug: slugify(fd.get("name")),
					isArchived: false,
					order: originalDessert?.order || 0,
				};

				const cat = data.catalog.find((c) => c.id === catId);
				if (!cat) {
					showToast("Категория не найдена", "error");
					return;
				}

				if (id && !id.startsWith("temp_")) {
					// Update existing dessert
					const idx = cat.desserts.findIndex((d) => d.id === id);
					if (idx !== -1) {
						cat.desserts[idx] = { ...cat.desserts[idx], ...payload };
					} else {
						showToast("Десерт не найден", "error");
						return;
					}
				} else {
					// Add new dessert
					payload.id = "des" + Date.now();
					cat.desserts.push(payload);
				}

				await saveAndRender();
				closeModal();
				const saved = findDessert(id);
				if (saved) {
					const { key, label } = dessertStatus(saved);
					if (key === "published") {
						showToast(`Сохранено и опубликовано: «${saved.name}»`, "success");
					} else {
						showToast(`Сохранено (${label}): «${saved.name}»`, "success");
					}
				} else {
					showToast("Сохранено!", "success");
				}
			});
	}

	// Локальный предпросмотр карточки десерта в стиле витрины.
	// Разметка и классы повторяют карточку каталога (шаблон витрины),
	// чтобы предпросмотр совпадал с реальным отображением: фото 3:4,
	// вертикальная карточка. Черновик из формы не сохраняется в базу.
	// Переключатель вверху показывает компактный вид карточки или
	// развёрнутый вид (модалка карточки на сайте).
	function showDessertPreview(draft) {
		document.getElementById("dessert-preview-modal")?.remove();
		const photos = Array.isArray(draft.photos) && draft.photos.length
			? draft.photos
			: (draft.image ? [draft.image] : []);
		const mainImage = draft.image || photos[0] || "";
		const orderText = data?.settings?.orderButtonText || "Заказать";

		const compactView = () => {
			const price = draft.price
				? `${draft.price}${draft.unit ? " " + draft.unit : " ₽"}`
				: "";
			const oldPrice = draft.oldPrice
				? `<span class="old-price">${draft.oldPrice}</span>`
				: "";
			return `
	         <article class="dessert-card">
	           ${mainImage ? `<div class="dessert-image"><img src="${mainImage}" alt="${draft.name || ""}"></div>` : ""}
	           <div class="dessert-info">
	             <h3>${draft.name || "Без названия"}</h3>
	             ${draft.shortDescription ? `<p class="dessert-short-desc">${draft.shortDescription}</p>` : ""}
	             <div class="dessert-cost">
	               <div class="dessert-price">
	                 ${oldPrice}
	                 <span class="current-price">${price}</span>
	               </div>
	             </div>
	             <button type="button" class="btn btn-primary btn-sm" disabled>${orderText}</button>
	           </div>
	         </article>`;
		};

		const expandedView = () => {
			const priceHtml = `<span class="current-price">${draft.price || ""}${draft.unit ? " " + draft.unit : ""}</span>`;
			const priceWithOld = draft.oldPrice
				? `<span class="old-price">${draft.oldPrice}</span> ${priceHtml}`
				: priceHtml;
			const thumbnails = photos.length
				? `<div class="modal-thumbnails">${photos
					.map((p, i) => `<div class="modal-thumbnail ${i === 0 ? "active" : ""}" data-src="${p}"><img src="${p}" alt="${draft.name || ""}"></div>`)
					.join("")}</div>`
				: "";
			const description =
				draft.fullDescription || draft.shortDescription || "";
			return `
	         <div class="modal-dessert">
	           <div class="modal-gallery">
	             <div class="modal-main-image" id="admin-preview-main-image">
	               ${mainImage ? `<img src="${mainImage}" alt="${draft.name || ""}" id="admin-preview-main-img">` : ""}
	             </div>
	             ${thumbnails}
	           </div>
	           <div class="modal-info">
	             <h2>${draft.name || "Без названия"}</h2>
	             <div class="modal-price">${priceWithOld}</div>
	             ${draft.priceNote ? `<div class="price-note">${draft.priceNote}</div>` : ""}
	             <div class="modal-description">${description}</div>
	             <button type="button" class="btn btn-primary btn-order" disabled>${orderText}</button>
	           </div>
	         </div>`;
		};

		const html = `
	     <div class="modal-overlay active" id="dessert-preview-modal">
	       <div class="modal-content dessert-preview-content">
	         <div class="modal-header">
	           <h3 class="modal-title">👁️ Предпросмотр карточки</h3>
	           <button class="modal-close" id="dessert-preview-close">×</button>
	         </div>
	         <div class="preview-view-switch" role="group" aria-label="Вид карточки">
	           <button type="button" class="btn btn-sm btn-secondary active" data-preview-view="compact">Карточка в списке</button>
	           <button type="button" class="btn btn-sm btn-secondary" data-preview-view="expanded">Развёрнутый вид</button>
	         </div>
	         <p class="hint-text">Так карточка будет выглядеть на витрине. Публикация не выполняется.</p>
	         <div id="dessert-preview-body">${compactView()}</div>
	       </div>
	     </div>
	   `;
		document.body.insertAdjacentHTML("beforeend", html);
		const modal = document.getElementById("dessert-preview-modal");
		const body = modal?.querySelector("#dessert-preview-body");

		const renderView = (view) => {
			if (!body) return;
			body.innerHTML = view === "expanded" ? expandedView() : compactView();
			modal
				?.querySelectorAll("[data-preview-view]")
				.forEach((b) => b.classList.toggle("active", b.dataset.previewView === view));
			if (view === "expanded") {
				const mainImg = body.querySelector("#admin-preview-main-img");
				body.querySelectorAll(".modal-thumbnail").forEach((thumb) => {
					thumb.addEventListener("click", () => {
						if (mainImg && thumb.dataset.src) mainImg.src = thumb.dataset.src;
						body.querySelectorAll(".modal-thumbnail").forEach((t) => t.classList.remove("active"));
						thumb.classList.add("active");
					});
				});
			}
		};

		modal
			?.querySelectorAll("[data-preview-view]")
			.forEach((btn) => btn.addEventListener("click", () => renderView(btn.dataset.previewView)));

		modal?.querySelector("#dessert-preview-close")?.addEventListener("click", () =>
			modal.remove(),
		);
		modal?.addEventListener("click", (e) => {
			if (e.target === modal) modal.remove();
		});
	}

	function renderDessertPhotos(photos) {
		const grid = document.getElementById("dessert-photos-grid");
		if (!grid) return;

		grid.innerHTML = photos
			.map(
				(photo, i) => `
      <div class="photo-item" data-index="${i}" data-photo="${encodeURIComponent(photo)}" style="position:relative">
        <img src="${photo}" style="width:80px;height:80px;object-fit:cover;border-radius:8px">
        <button type="button" class="btn btn-danger btn-sm" style="position:absolute;top:2px;right:2px;padding:2px 6px" onclick="deleteCurrentDessertPhoto(${i})">×</button>
        ${i === 0 ? '<span style="position:absolute;bottom:2px;left:2px;font-size:10px;background:rgba(0,0,0,0.6);color:#fff;padding:1px 4px;border-radius:3px">👑</span>' : ""}
      </div>
    `,
			)
			.join("");
	}

	window.deleteCurrentDessertPhoto = (index) => {
		const photos = getCurrentPhotos();
		const removed = photos.splice(index, 1)[0];
		setCurrentPhotos(photos);
		renderDessertPhotos(photos);
		initPhotosSortable();

		// Удаляем файл с диска
		if (removed) {
			deleteFileFromDisk(removed);
		}
	};


	async function deleteDessert(id) {
		if (!confirm("Удалить десерт со всеми фотографиями?")) return;

		for (const cat of data.catalog) {
			const dessert = cat.desserts.find((d) => d.id === id);
			if (dessert) {
				// Удаляем все фотографии с диска
				if (dessert.image) {
					await deleteFileFromDisk(dessert.image);
				}
				for (const photo of dessert.photos || []) {
					await deleteFileFromDisk(photo);
				}
			}
			cat.desserts = cat.desserts.filter((d) => d.id !== id);
		}

		await saveAndRender();
	}

	// ============ PORTFOLIO CRUD ============
	async function addPortfolioCategory() {
		const name = prompt("Название категории:");
		if (!name) return;

		data.portfolio = data.portfolio || { categories: [], subtitle: "" };
		const newCat = {
			id: "port" + Date.now(),
			name,
			isVisible: true,
			coverPhoto: "",
			photos: [],
			order: data.portfolio.categories.length,
		};

		data.portfolio.categories.push(newCat);
		await saveAndRender();
	}

	async function deletePortfolioCategory(id) {
		if (!confirm("Удалить категорию со всеми фотографиями?")) return;

		const cat = data.portfolio?.categories?.find((c) => c.id === id);
		if (cat) {
			// Удаляем фотографии с диска
			for (const photo of cat.photos || []) {
				if (photo) await deleteFileFromServer(photo);
			}
		}

		data.portfolio.categories = data.portfolio.categories.filter(
			(c) => c.id !== id,
		);
		await saveAndRender();
	}

	async function uploadPortfolioPhoto(input) {
		const catId = input.dataset.cat;
		const files = Array.from(input.files);
		if (!files.length) return;

		data.portfolio = data.portfolio || { categories: [], subtitle: "" };
		const cat = data.portfolio.categories.find((c) => c.id === catId);
		if (!cat) return;

		for (const file of files) {
			try {
				const formData = new FormData();
				formData.append("file", file);
				formData.append("folder", "portfolio");

				const res = await fetch("/api/admin/upload", {
					method: "POST",
					body: formData,
				});
				const json = await res.json();

				if (json.url) {
					// Добавляем в начало списка
					cat.photos.unshift(json.url);
				}
			} catch {
				console.error("Upload error:", err);
			}
		}

		await savePortfolioData();
		await renderSection("portfolio");
		showToast(`Загружено ${files.length} фото`);
	}

	async function deletePortfolioPhoto(catId, photoEncoded) {
		const cat = data.portfolio?.categories?.find((c) => c.id === catId);
		if (!cat) return;

		// Идентифицируем фото по URL, а не по индексу из DOM,
		// который устаревает после перетаскивания миниатюр.
		const photo = decodeURIComponent(photoEncoded || "");
		const index = (cat.photos || []).indexOf(photo);
		if (index === -1) return;

		if (photo) {
			await deleteFileFromServer(photo);
		}

		cat.photos.splice(index, 1);

		// Если удалили обложку, сбрасываем
		if (cat.coverPhoto === photo) {
			cat.coverPhoto = cat.photos[0] || "";
		}

		await savePortfolioData();
		await renderSection("portfolio");
	}

	async function deleteFileFromServer(path) {
		if (!path) return;
		try {
			await fetch("/api/admin/file", {
				method: "DELETE",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ path }),
			});
		} catch (err) {
			console.error("Error deleting file:", err);
		}
	}

	// ============ FAQ CRUD ============
	function showFAQModal(item = null, index = null) {
		const html = `
      <div class="modal-overlay active" id="faq-modal">
        <div class="modal-content">
          <div class="modal-header">
            <h3 class="modal-title">${item ? "Редактировать" : "Новый"} вопрос</h3>
            <button class="modal-close" onclick="closeModal()">×</button>
          </div>
          <form id="faq-form">
            <div class="form-group">
              <label>Вопрос</label>
              <input type="text" name="question" value="${item?.question || ""}" required>
            </div>
            <div class="form-group">
              <label>Ответ</label>
              <textarea name="answer" rows="4" required>${item?.answer || ""}</textarea>
            </div>
            <input type="hidden" name="index" value="${index ?? ""}">
            <div class="form-actions">
              <button type="submit" class="btn btn-primary">💾 Сохранить</button>
              <button type="button" class="btn btn-secondary" onclick="closeModal()">Отмена</button>
            </div>
          </form>
        </div>
      </div>
    `;

		document.body.insertAdjacentHTML("beforeend", html);

		document
			.getElementById("faq-form")
			.addEventListener("submit", async (e) => {
				e.preventDefault();
				const fd = new FormData(e.target);
				const idx = fd.get("index");

				const payload = {
					id: item?.id || "faq" + Date.now(),
					question: fd.get("question"),
					answer: fd.get("answer"),
				};

				if (idx !== "") {
					data.faq[parseInt(idx)] = payload;
				} else {
					data.faq.push(payload);
				}

				await saveAndRender();
				closeModal();
			});
	}

	async function deleteFAQ(index) {
		if (!confirm("Удалить вопрос?")) return;
		data.faq.splice(index, 1);
		await saveAndRender();
	}

	// ============ REVIEWS CRUD ============
	function showReviewModal(item = null, index = null) {
		const currentScreenshot = item?.screenshot || "";
		const html = `
      <div class="modal-overlay active" id="review-modal">
        <div class="modal-content">
          <div class="modal-header">
            <h3 class="modal-title">${item ? "Редактировать" : "Новый"} отзыв</h3>
            <button class="modal-close" onclick="closeModal()">×</button>
          </div>
          <form id="review-form">
            <p class="hint-text">📌 Отзыв — это либо текст, либо скриншот. Нельзя использовать оба варианта сразу: при загрузке скриншота текст вводить нельзя, а если написан текст — скриншот загрузить нельзя.</p>
            <div class="form-group">
              <label>Имя клиента</label>
              <input type="text" name="clientName" value="${item?.clientName || ""}" required>
            </div>
            <div class="form-group">
              <label>Текст отзыва</label>
              <textarea name="text" id="review-text-field" rows="4" ${currentScreenshot ? "disabled" : "required"}>${item?.text || ""}</textarea>
            </div>
            <div class="form-group">
              <label>Дата</label>
              <input type="date" name="date" value="${item?.date || new Date().toISOString().split("T")[0]}">
            </div>
            <div class="form-group">
              <label>Скриншот</label>
              <div class="image-upload" id="review-image-upload">
                <input type="hidden" name="screenshot" value="${currentScreenshot}" id="review-screenshot-field">
                <input type="hidden" name="oldScreenshot" value="${currentScreenshot}" id="review-old-screenshot">
                <img src="${currentScreenshot}" class="image-preview review-image-preview ${currentScreenshot ? "" : "hidden"}" id="review-img-preview">
                <div class="image-upload-buttons">
                  <input type="file" id="review-img-input" accept="image/*" style="display:none">
                  <button type="button" class="btn btn-secondary" onclick="document.getElementById('review-img-input').click()">📷 Загрузить</button>
                  ${currentScreenshot ? '<button type="button" class="btn btn-danger btn-sm" id="review-delete-img">🗑️ Удалить</button>' : ""}
                </div>
              </div>
            </div>
            <input type="hidden" name="index" value="${index ?? ""}">
            <div class="form-actions">
              <button type="submit" class="btn btn-primary">💾 Сохранить</button>
              <button type="button" class="btn btn-secondary" onclick="closeModal()">Отмена</button>
            </div>
          </form>
        </div>
      </div>
    `;

		document.body.insertAdjacentHTML("beforeend", html);

		const reviewTextField = document.getElementById("review-text-field");
		const reviewImgInput = document.getElementById("review-img-input");
		const reviewScreenshotField = document.getElementById("review-screenshot-field");

		function syncReviewTextState() {
			const hasScreenshot = Boolean(reviewScreenshotField?.value);
			if (reviewTextField) {
				reviewTextField.disabled = hasScreenshot;
				if (hasScreenshot) {
					reviewTextField.removeAttribute("required");
				} else {
					reviewTextField.setAttribute("required", "");
				}
			}
		}
		syncReviewTextState();

		reviewTextField?.addEventListener("input", () => {
			if ((reviewTextField.value || "").trim() && reviewScreenshotField?.value) {
				showToast("Нельзя совмещать текст и скриншот: сначала удалите скриншот", "error");
				reviewTextField.value = "";
			}
		});

		document
			.getElementById("review-img-input")
			?.addEventListener("change", (e) => {
				if ((reviewTextField?.value || "").trim()) {
					showToast("Нельзя совмещать текст и скриншот: сначала очистите текст отзыва", "error");
					e.target.value = "";
					return;
				}
				uploadImage(
					e.target.files[0],
					"screenshot",
					"review-img-preview",
					() => {
						// After new image upload, remove old screenshot file
						const oldScreenshot = document.getElementById(
							"review-old-screenshot",
						)?.value;
						if (oldScreenshot) {
							deleteFileFromServer(oldScreenshot);
							document.getElementById("review-old-screenshot").value = "";
						}
						// Show delete button after upload
						const uploadDiv = document.getElementById("review-image-upload");
						const buttonsDiv = uploadDiv?.querySelector(
							".image-upload-buttons",
						);
						if (buttonsDiv && !buttonsDiv.querySelector("#review-delete-img")) {
							const btn = document.createElement("button");
							btn.type = "button";
							btn.className = "btn btn-danger btn-sm";
							btn.id = "review-delete-img";
							btn.textContent = "🗑️ Удалить";
							btn.onclick = deleteReviewImage;
							buttonsDiv.appendChild(btn);
						}
						syncReviewTextState();
					},
				);
			});

		// Delete image button handler
		document
			.getElementById("review-delete-img")
			?.addEventListener("click", deleteReviewImage);

		function deleteReviewImage() {
			const screenshot = document.getElementById(
				"review-screenshot-field",
			)?.value;
			if (screenshot) {
				deleteFileFromServer(screenshot);
			}
			document.getElementById("review-screenshot-field").value = "";
			document.getElementById("review-img-preview").classList.add("hidden");
			document.getElementById("review-img-preview").src = "";
			const deleteBtn = document.getElementById("review-delete-img");
			if (deleteBtn) deleteBtn.remove();
			syncReviewTextState();
		}

		document
			.getElementById("review-form")
			.addEventListener("submit", async (e) => {
				e.preventDefault();
				const fd = new FormData(e.target);
				const idx = fd.get("index");
				const text = (fd.get("text") || "").toString().trim();
				const screenshot = (fd.get("screenshot") || "").toString().trim();

				if (text && screenshot) {
					showToast("Выберите что-то одно: либо текст, либо скриншот", "error");
					return;
				}
				if (!text && !screenshot) {
					showToast("Заполните текст отзыва или загрузите скриншот", "error");
					return;
				}

				const payload = {
					id: item?.id || "rev" + Date.now(),
					clientName: fd.get("clientName"),
					text: screenshot ? "" : text,
					date: fd.get("date"),
					screenshot: screenshot,
					isVisible: item?.isVisible !== false,
				};

				if (idx !== "") {
					data.reviews[parseInt(idx)] = payload;
				} else {
					data.reviews.push(payload);
				}

				await saveAndRender();
				closeModal();
			});
	}

	async function deleteReview(index) {
		if (!confirm("Удалить отзыв?")) return;
		const review = data.reviews[index];
		if (review?.screenshot) {
			await deleteFileFromServer(review.screenshot);
		}
		data.reviews.splice(index, 1);
		await saveAndRender();
	}

	// ============ SECTIONS ============
	async function saveSectionsOrder() {
		const list = document.getElementById("sections-sortable");
		if (!list) return;

		const order = [];
		list.querySelectorAll("[data-section]").forEach((el) => {
			order.push(el.dataset.section);
		});

		data.sections = order;

		// Сохраняем порядок секций на сервер
		const res = await fetch("/api/admin/sections", {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(order),
		});

		if (res.ok) {
			showToast("Порядок секций сохранён!");
			// Перерисовываем текущую секцию без перезагрузки данных
			await renderSection("sections");
			setTimeout(initSortable, 100);
		} else {
			showToast("Ошибка сохранения", "error");
		}
	}

	function initSortable() {
		if (typeof Sortable === "undefined") return;

		const catalogList = document.getElementById("catalog-list");
		if (catalogList && currentSection === "catalog") {
			// Сортировка категорий
			if (catalogList.sortable) catalogList.sortable.destroy();
			catalogList.sortable = new Sortable(catalogList, {
				animation: 150,
				ghostClass: "sortable-ghost",
				draggable: ".catalog-category",
				handle: ".drag-handle",
				onEnd: async () => {
					const items = [...catalogList.querySelectorAll(".catalog-category")];
					data.catalog = items
						.map((el) => {
							const cat = data.catalog.find(
								(c) => c.id === el.dataset.categoryId,
							);
							return cat;
						})
						.filter(Boolean);
					await saveAndRender();
				},
			});

			// Сортировка десертов внутри категорий
			catalogList.querySelectorAll(".desserts-list").forEach((list) => {
				if (list.sortable) list.sortable.destroy();
				list.sortable = new Sortable(list, {
					animation: 150,
					ghostClass: "sortable-ghost",
					draggable: ".dessert-item",
					handle: ".drag-handle",
					onEnd: async () => {
						const catId = list.dataset.categoryId;
						const cat = data.catalog.find((c) => c.id === catId);
						if (!cat) return;

						const items = [...list.querySelectorAll(".dessert-item")];
						const newOrder = items.map((el) => el.dataset.dessertId);

						// Пересортируем десерты
						cat.desserts = newOrder
							.map((id, i) => {
								const d = cat.desserts.find((dessert) => dessert.id === id);
								if (d) d.order = i;
								return d;
							})
							.filter(Boolean);

						await saveCatalogOnly();
					},
				});
			});
		}

		const sectionsList = document.getElementById("sections-sortable");
		if (sectionsList && currentSection === "sections") {
			new Sortable(sectionsList, {
				animation: 150,
				ghostClass: "sortable-ghost",
			});
		}

		// FAQ sorting
		const faqList = document.getElementById("faq-list");
		if (faqList && currentSection === "faq") {
			if (faqList.sortable) {
				faqList.sortable.destroy();
			}
			new Sortable(faqList, {
				animation: 200,
				ghostClass: "sortable-ghost",
				chosenClass: "sortable-chosen",
				draggable: ".faq-item-admin",
				handle: ".faq-drag",
				touchStartThreshold: 5,
				delay: 150,
				delayOnTouchOnly: true,
				onEnd: async () => {
					const items = [...faqList.querySelectorAll(".faq-item-admin")];
					const newOrder = items
						.map((el) => {
							const idx = parseInt(el.dataset.index);
							return data.faq[idx];
						})
						.filter(Boolean);
					data.faq = newOrder;
					const res = await fetch("/api/admin/faq", {
						method: "PUT",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify(data.faq),
					});
					if (res.ok) {
						await loadData();
						await renderSection("faq");
					}
				},
			});
		}

		// Reviews sorting
		const reviewsList = document.getElementById("reviews-list");
		if (reviewsList && currentSection === "reviews") {
			if (reviewsList.sortable) {
				reviewsList.sortable.destroy();
			}
			new Sortable(reviewsList, {
				animation: 200,
				ghostClass: "sortable-ghost",
				chosenClass: "sortable-chosen",
				draggable: ".review-item-admin",
				handle: ".drag-handle",
				touchStartThreshold: 5,
				delay: 150,
				delayOnTouchOnly: true,
				onEnd: async () => {
					const items = [...reviewsList.querySelectorAll(".review-item-admin")];
					const newOrder = items
						.map((el) => {
							const idx = parseInt(el.dataset.index);
							return data.reviews[idx];
						})
						.filter(Boolean);
					data.reviews = newOrder;
					const res = await fetch("/api/admin/reviews", {
						method: "PUT",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify(data.reviews),
					});
					if (res.ok) {
						await loadData();
						await renderSection("reviews");
					}
				},
			});
		}

		// Portfolio categories sorting
		const portfolioList = document.getElementById("portfolio-list");
		if (portfolioList && currentSection === "portfolio") {
			// Destroy existing sortable instances before creating new ones
			if (portfolioList.sortable) {
				portfolioList.sortable.destroy();
			}
			portfolioList.querySelectorAll(".photos-sortable").forEach((list) => {
				if (list.sortable) {
					list.sortable.destroy();
				}
			});

			new Sortable(portfolioList, {
				animation: 200,
				ghostClass: "sortable-ghost",
				chosenClass: "sortable-chosen",
				draggable: ".portfolio-cat",
				handle: ".drag-handle",
				touchStartThreshold: 5,
				onEnd: async () => {
					const items = [...portfolioList.querySelectorAll(".portfolio-cat")];
					// Rebuild categories array in DOM order
					const reorderedCats = items
						.map((el) => {
							const cat = data.portfolio?.categories?.find(
								(c) => c.id === el.dataset.categoryId,
							);
							if (cat) cat.order = items.indexOf(el);
							return cat;
						})
						.filter(Boolean);
					data.portfolio.categories = reorderedCats;
					await savePortfolioData();
				},
			});

			// Photos sorting within each category
			portfolioList.querySelectorAll(".photos-sortable").forEach((list) => {
				new Sortable(list, {
					animation: 200,
					ghostClass: "sortable-ghost",
					chosenClass: "sortable-chosen",
					draggable: ".photo-thumb",
					// Кнопки «★» и «×» внутри миниатюры: клик не должен начинать drag
					filter: "button, a, input, label, select, textarea",
					preventOnFilter: false,
					delay: 150,
					delayOnTouchOnly: true,
					touchStartThreshold: 3,
					forceFallback: true,
					onEnd: async (evt) => {
						// Реального перемещения не было — не пересохраняем порядок
						if (evt.oldIndex === evt.newIndex) return;
						const catId = list.dataset.category;
						const cat = data.portfolio?.categories?.find((c) => c.id === catId);
						if (!cat) return;

						const items = [...list.querySelectorAll(".photo-thumb")];
						const newPhotos = items
							.map((el) => decodeURIComponent(el.dataset.photo))
							.filter(Boolean);

						// Update cover if needed
						if (cat.coverPhoto && !newPhotos.includes(cat.coverPhoto)) {
							cat.coverPhoto = newPhotos[0] || "";
						}

						cat.photos = newPhotos;
						await savePortfolioData();
						await renderSection("portfolio");
					},
				});
			});
		}
	}

	// ============ BACKUPS ============
	async function createBackup() {
		try {
			const res = await fetch("/api/backup/create", { method: "POST" });
			const json = await res.json();
			if (json.success) {
				showToast("Бэкап создан!");
				await renderSection("backups");
			}
		} catch {
			showToast("Ошибка создания бэкапа", "error");
		}
	}

	// ============ УТИЛИТЫ ============
	async function saveAndRender() {
		// Сохраняем весь каталог, портфолио, faq, reviews
		const results = await Promise.allSettled([
			fetch("/api/admin/catalog", {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(data.catalog),
			}),
			fetch("/api/admin/portfolio", {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(data.portfolio),
			}),
			fetch("/api/admin/faq", {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(data.faq),
			}),
			fetch("/api/admin/reviews", {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(data.reviews),
			}),
		]);

		// Проверяем ошибки
		const errors = results.filter(
			(r) => r.status === "rejected" || !r.value.ok,
		);
		if (errors.length > 0) {
			console.error("Save errors:", errors);
			showToast("Ошибка сохранения", "error");
		}

		await loadData();
		await renderSection(currentSection);

		// Инициализируем сортировку после рендера
		if (currentSection === "catalog") {
			setTimeout(initSortable, 100);
		}
		if (currentSection === "promo") setTimeout(initPromoPhotosSortable, 100);

		showToast("Сохранено!");
	}

	function initPromoPhotosSortable() {
		const grid = document.getElementById("promo-photos-grid");
		if (!grid || typeof Sortable === "undefined") return;
		if (grid.sortable) grid.sortable.destroy();
		grid.sortable = new Sortable(grid, {
			animation: 200,
			ghostClass: "sortable-ghost",
			chosenClass: "sortable-chosen",
			draggable: ".photo-item",
			// Клики по кнопкам внутри карточки не должны начинать перетаскивание,
			// иначе forceFallback перехватывает mousedown и delete не срабатывает с первого раза
			filter: "button, a, input, label, select, textarea",
			preventOnFilter: false,
			delay: 150,
			delayOnTouchOnly: true,
			touchStartThreshold: 3,
			forceFallback: true,
			onEnd: async (evt) => {
				// Порядок не менялся (клик вместо реального drag) — ничего не сохраняем
				if (evt.oldIndex === evt.newIndex) return;
				data.promo.images = [...grid.querySelectorAll(".photo-item")]
					.map((item) => decodeURIComponent(item.dataset.photo))
					.filter(Boolean);
				try {
					const response = await fetch("/api/promo/reorder", {
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify({ orderedImages: data.promo.images }),
					});
					const result = await response.json();
					if (!response.ok || !result.success) {
						throw new Error(result.error || "Ошибка сохранения порядка фотографий");
					}
					data.promo.images = result.images || data.promo.images;
					showToast("Порядок фотографий сохранён");
				} catch (error) {
					console.error("Promo photo reorder failed:", error);
					showToast(error.message || "Ошибка сохранения порядка фотографий", "error");
					await loadData();
					await renderSection("promo");
				}
			},
		});
	}

	async function uploadImage(file, fieldName, previewId, onSuccess) {
		if (!file) return;

		const formData = new FormData();
		formData.append("file", file);
		formData.append("folder", "logo");

		// Определяем папку по имени поля
		const folderMap = {
			logoImage: "logo",
			heroBackgroundImage: "about",
			promoBackgroundImage: "promo",
			aboutPhoto: "about",
			image: "desserts",
			screenshot: "reviews",
		};
		formData.set("folder", folderMap[fieldName] || "about");

		// Передаём oldPath для удаления старого файла
		const oldPathInput = document.querySelector(`[name="${fieldName}"]`);
		const oldPath = oldPathInput?.value;
		if (oldPath) {
			formData.append("oldPath", oldPath);
		}

		try {
			const res = await fetch("/api/admin/upload", {
				method: "POST",
				body: formData,
			});
			const json = await res.json();

			if (json.url) {
				document.querySelector(`[name="${fieldName}"]`).value = json.url;
				const preview = document.getElementById(previewId);
				if (preview) preview.src = json.url;
				if (fieldName === "promoBackgroundImage") {
					const deleteButton = document.querySelector('[data-action="deletePromoBackground"]');
					if (deleteButton) deleteButton.hidden = false;
				}
				if (fieldName === "heroBackgroundImage") {
					const deleteButton = document.querySelector('[data-action="deleteHeroBackground"]');
					if (deleteButton) deleteButton.hidden = false;
					const heroPreview = document.getElementById(previewId);
					if (heroPreview) heroPreview.classList.remove("hidden");
				}
				if (typeof onSuccess === "function") {
					onSuccess(json.url);
				}
			}
		} catch {
			showToast("Ошибка загрузки", "error");
		}
	}

	window.deleteImage = async (fieldName, previewId) => {
		const input = document.querySelector(`[name="${fieldName}"]`);
		const preview = document.getElementById(previewId);

		// Получаем актуальный путь из скрытого input (может быть обновлён после загрузки)
		const currentPath = input?.value;

		// Удаляем файл с диска
		if (currentPath) {
			try {
				await fetch("/api/admin/file", {
					method: "DELETE",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ path: currentPath }),
				});
			} catch (err) {
				console.error("Error deleting file:", err);
			}
		}

		if (input) input.value = "";
		if (preview) {
			preview.src = "";
			preview.removeAttribute("src");
		}
	};

	async function deleteHeroBackground() {
		const button = document.querySelector('[data-action="deleteHeroBackground"]');
		const preview = document.getElementById("hero-bg-preview");
		const input = document.querySelector('[name="heroBackgroundImage"]');
		if (!input?.value) return;

		if (button) button.disabled = true;
		try {
			const response = await fetch("/api/admin/hero-background", {
				method: "DELETE",
			});
			if (!response.ok) throw new Error("Не удалось удалить фоновое изображение");

			input.value = "";
			preview?.removeAttribute("src");
			preview?.classList.add("hidden");
			if (button) button.hidden = true;
			if (data?.hero) data.hero.backgroundImage = "";
			showToast("Фоновое изображение Hero удалено");
		} catch (err) {
			console.error("Hero background deletion failed:", err);
			showToast(err.message || "Ошибка удаления изображения", "error");
		} finally {
			if (button) button.disabled = false;
		}
	}

	window.applyColorPreset = (name) => {
		const preset = getColorPresets().find((p) => p.name === name);
		if (preset) {
			const content = document.getElementById("content");
			setColorControl(content.querySelector('[name="primary"]')?.closest('[data-color-control]'), preset.colors.primary);
			setColorControl(content.querySelector('[name="primaryHover"]')?.closest('[data-color-control]'), preset.colors.primaryHover);
			setColorControl(content.querySelector('[name="bg"]')?.closest('[data-color-control]'), preset.colors.bg);
			setColorControl(content.querySelector('[name="text"]')?.closest('[data-color-control]'), preset.colors.text);
			setColorControl(content.querySelector('[name="cardBg"]')?.closest('[data-color-control]'), preset.colors.cardBg);

			syncActiveColorPresetUI();
		}
	};

	window.closeModal = () => {
		document.querySelectorAll(".modal-overlay").forEach((m) => m.remove());
	};

	function slugify(text) {
		return text
			.toString()
			.toLowerCase()
			.replace(/\s+/g, "-")
			.replace(/[^a-zа-яё0-9-]/g, "")
			.replace(/-+/g, "-")
			.replace(/^-|-$/g, "");
	}

	function showToast(message, type = "success") {
		const toast = document.getElementById("toast");
		toast.textContent = message;
		toast.className = `toast ${type} show`;
		setTimeout(() => toast.classList.remove("show"), 3000);
	}

	// ============ ЗАПУСК ============
	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", init);
	} else {
		init();
	}
})();
