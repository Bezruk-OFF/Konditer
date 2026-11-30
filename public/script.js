/**
 * Публичный скрипт - SPA логика для сайта кондитера
 */

(() => {
	// Данные из API
	let siteData = null;

	// ============ ИНИЦИАЛИЗАЦИЯ ============
	async function init() {
		try {
			const response = await fetch("/api/data");
			siteData = await response.json();

			// Инициализация компонентов
			initCatalogTabs();
		initCatalogSearch();
			initPromoCarousel();
			initReviewsCarousel();
			initFAQ();
			initLightbox();
			initModal();
			initScrollTop();
			initContactTracking();
			initContactPopover();
			initMobileMenu();
			initStatsTracking();
			initPortfolio();
			initPromoGallery();
			initAnalytics();

			// Начальный рендер
			if (siteData.catalog && siteData.catalog.length) {
				showCategory(siteData.catalog[0].id);
			}

			// Роутер — после рендера и загрузки данных (deep link: /catalog/<slug>)
			initRouting();

			// Качество визита (с задержкой для отсеивания ботов)
			setTimeout(sendQualityVisit, 3000);
		} catch (err) {
			console.error("Init error:", err);
		}
	}

	// ============ ДИНАМИЧЕСКИЙ ГОД В КОПИРАЙТЕ ============
	// Страховка: EJS-рендер уже подставляет серверный год в статический index.html.
	// Если index.html не перегенерировался с прошлого года, выставляем год клиента.
	function updateCopyrightYear() {
		const yearEls = document.querySelectorAll(".copyright-year");
		if (!yearEls.length) return; // элемента нет — тихо выходим
		const currentYear = String(new Date().getFullYear());
		yearEls.forEach((el) => {
			if (el.textContent.trim() === currentYear) return; // год совпадает — DOM не трогаем
			el.textContent = currentYear;
			el.dataset.year = currentYear;
			// Обновляем data-copyright-template на контейнере, если он есть
			// (поддерживаем и плейсхолдер {year}, и уже подставленный 4-значный год)
			const container = el.closest("[data-copyright-template]");
			if (container) {
				container.dataset.copyrightTemplate = container.dataset.copyrightTemplate
					.replace(/\{year\}/, currentYear)
					.replace(/\b(19|20)\d{2}\b/, currentYear);
			}
		});
	}

	function initPromoGallery() {
		const gallery = document.querySelector(".promo-gallery");
		if (!gallery) return;
		let photos;
		try { photos = JSON.parse(gallery.dataset.photos || "[]"); } catch { photos = []; }
		if (!photos.length) return;
		const mainImage = gallery.querySelector("#promo-main-image");
		const thumbnails = [...gallery.querySelectorAll(".promo-thumbnail")];
		let activeIndex = 0;
		const show = (index) => {
			activeIndex = (index + photos.length) % photos.length;
			mainImage.src = photos[activeIndex];
			thumbnails.forEach((thumb, i) => {
				thumb.classList.toggle("active", i === activeIndex);
				if (i === activeIndex) thumb.scrollIntoView({ block: "nearest", inline: "nearest" });
			});
		};
		thumbnails.forEach((thumb) => thumb.addEventListener("click", () => show(Number(thumb.dataset.index))));
		gallery.querySelector(".promo-gallery-main")?.addEventListener("click", () => { track("promo_click"); window.openLightbox?.(photos, activeIndex, show); });
		let startX = 0;
		gallery.addEventListener("touchstart", (event) => { startX = event.changedTouches[0].screenX; }, { passive: true });
		gallery.addEventListener("touchend", (event) => {
			const delta = startX - event.changedTouches[0].screenX;
			if (Math.abs(delta) > 45) show(activeIndex + (delta > 0 ? 1 : -1));
		}, { passive: true });
	}

	// ============ ТАБЫ КАТАЛОГА ============
	function initCatalogTabs() {
		const tabs = document.querySelectorAll(".catalog-tabs .tab-btn");
		tabs.forEach((tab) => {
			tab.addEventListener("click", () => {
				const categoryId = tab.dataset.category;
				showCategory(categoryId);
			});
		});
	}

	function showCategory(categoryId) {
		// Обновляем табы
		document.querySelectorAll(".catalog-tabs .tab-btn").forEach((btn) => {
			btn.classList.toggle("active", btn.dataset.category === categoryId);
		});

		// Показываем нужную категорию
		document.querySelectorAll(".category-section").forEach((section) => {
			section.style.display =
				section.dataset.category === categoryId ? "grid" : "none";
		});

		// Отправляем статистику просмотра каталога
		sendStats("/api/stats/catalog-view");
	}

	// ============ ПОИСК ПО КАТАЛОГУ ============
	function initCatalogSearch() {
		const searchInput = document.getElementById("catalog-search-input");
		const resultsInfo = document.getElementById("catalog-results-info");
		if (!searchInput) return;

		searchInput.addEventListener("input", () => {
			const query = searchInput.value.trim().toLowerCase();
			filterCatalog(query);
		});

		// Reset search when switching categories
		document.querySelectorAll(".catalog-tabs .tab-btn").forEach((tab) => {
			tab.addEventListener("click", () => {
				searchInput.value = "";
				filterCatalog("");
			});
		});
	}

	function filterCatalog(query) {
		const activeSection = document.querySelector('.category-section[style*="grid"]')
			|| document.querySelector('.category-section:not([style*="none"])');
		const resultsInfo = document.getElementById("catalog-results-info");

		if (!activeSection) {
			if (resultsInfo) resultsInfo.innerHTML = "";
			return;
		}

		const cards = activeSection.querySelectorAll(".dessert-card");
		let visibleCount = 0;

		cards.forEach((card) => {
			const name = card.querySelector("h3")?.textContent || "";
			const desc = card.querySelector(".dessert-short-desc")?.textContent || "";
			const match = name.toLowerCase().includes(query) || desc.toLowerCase().includes(query);

			if (match) {
				card.style.display = "";
				visibleCount++;
			} else {
				card.style.display = "none";
			}
		});

		updateResultsInfo(resultsInfo, visibleCount, query);
	}

	function updateResultsInfo(container, count, query) {
		if (!container) return;

		if (!query) {
			container.innerHTML = "";
			return;
		}

		let foundText;
		if (count === 0) {
			foundText = "Ничего не найдено";
		} else {
			foundText = `Найден${count === 1 ? "" : "о"} ${count} ${declineResult(count)}`;
		}

		let resetButton = "";
		if (count === 0) {
			resetButton = ` <button type="button" class="btn btn-primary btn-sm catalog-reset-search" id="catalog-reset-search">Сбросить</button>`;
		}

		container.innerHTML = foundText + resetButton;

		const resetBtn = document.getElementById("catalog-reset-search");
		if (resetBtn) {
			resetBtn.addEventListener("click", () => {
				const searchInput = document.getElementById("catalog-search-input");
				if (searchInput) {
					searchInput.value = "";
					filterCatalog("");
					searchInput.focus();
				}
			});
		}
	}

	function declineResult(count) {
		const lastDigit = count % 10;
		const lastTwoDigits = count % 100;
		if (lastTwoDigits >= 11 && lastTwoDigits <= 19) return "результатов";
		if (lastDigit === 1) return "результат";
		if (lastDigit >= 2 && lastDigit <= 4) return "результата";
		return "результатов";
	}

	// ============ КАРУСЕЛЬ ПРОМО ============
	function initPromoCarousel() {
		const carousel = document.querySelector(
			".promo .carousel-track, .promo .reviews-track",
		);
		if (!carousel) return;

		const prevBtn = document.querySelector(".promo .carousel-prev");
		const nextBtn = document.querySelector(".promo .carousel-next");

		if (prevBtn) {
			prevBtn.addEventListener("click", () => {
				carousel.scrollBy({ left: -carousel.offsetWidth, behavior: "smooth" });
			});
		}
		if (nextBtn) {
			nextBtn.addEventListener("click", () => {
				carousel.scrollBy({ left: carousel.offsetWidth, behavior: "smooth" });
			});
		}
	}

	// ============ КАРУСЕЛЬ ОТЗЫВОВ ============
	function initReviewsCarousel() {
		const carousel = document.querySelector(".reviews .reviews-track");
		if (!carousel) return;

		const prevBtn = document.querySelector(".reviews .carousel-prev");
		const nextBtn = document.querySelector(".reviews .carousel-next");
		const cards = [...carousel.querySelectorAll(".review-card")];

		cards.forEach((card) => {
			const wrap = card.querySelector(".review-text-wrap");
			const preview = card.querySelector(".review-text-preview");
			const full = card.querySelector(".review-text-full");
			const button = card.querySelector(".review-read-more");
			if (!wrap || !preview || !full || !button) return;

			const scrollBox = card.querySelector(".review-text-scroll");

			const layoutPreview = () => {
				if (card.classList.contains("review-expanded")) return;
				if (!scrollBox) return;

				// Кнопка занимает место в потоке — резервируем её, чтобы
				// текст обрезался ровно по высоте свободной области
				button.hidden = false;
				const available = scrollBox.clientHeight;
				if (!available) return;

				const styles = getComputedStyle(preview);
				const lineHeight =
					parseFloat(styles.lineHeight) ||
					parseFloat(styles.fontSize) * 1.6 ||
					20;

				// Полная высота текста без ограничения по числу строк
				preview.style.setProperty("-webkit-line-clamp", "none");
				const fullHeight = preview.scrollHeight;
				const lines = Math.max(1, Math.floor(available / lineHeight));

				// Текст не помещается — показываем многоточие и кнопку
				const truncated = fullHeight > available + 1;
				button.hidden = !truncated;
				preview.style.setProperty(
					"-webkit-line-clamp",
					truncated ? String(lines) : "none",
				);
			};

			layoutPreview();
			if ("ResizeObserver" in window) {
				new ResizeObserver(layoutPreview).observe(wrap);
			}

			button.addEventListener("click", () => {
				const expanded = card.classList.toggle("review-expanded");
				preview.hidden = expanded;
				full.hidden = !expanded;
				button.textContent = expanded ? "Свернуть" : "Читать далее";
				if (scrollBox) scrollBox.scrollTop = 0;
				if (!expanded) layoutPreview();
			});
		});

		function scrollOneCard(direction) {
			const first = cards[0];
			if (!first) return;
			const step = cards[1]
				? cards[1].offsetLeft - first.offsetLeft
				: first.offsetWidth;
			carousel.scrollBy({ left: direction * step, behavior: "smooth" });
		}

		// Аналитика: любое взаимодействие с каруселью = один просмотр отзывов за визит
		const trackReviews = () => track("reviews_view", {}, "reviews_view");
		cards.forEach((card) => card.addEventListener("click", trackReviews));
		prevBtn?.addEventListener("click", trackReviews);
		nextBtn?.addEventListener("click", trackReviews);
		let swipeX = null;
		carousel.addEventListener("touchstart", (e) => { swipeX = e.touches[0].clientX; }, { passive: true });
		carousel.addEventListener("touchmove", (e) => {
			if (swipeX !== null && Math.abs(e.touches[0].clientX - swipeX) > 20) { swipeX = null; trackReviews(); }
		}, { passive: true });
		carousel.addEventListener("wheel", (e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) trackReviews(); }, { passive: true });

		if (prevBtn) {
			prevBtn.addEventListener("click", () => scrollOneCard(-1));
		}
		if (nextBtn) {
			nextBtn.addEventListener("click", () => {
				scrollOneCard(1);
				sendStats("/api/stats/reviews/view");
			});
		}
	}

	// ============ FAQ АККОРДЕОН ============
	function initFAQ() {
		const faqItems = document.querySelectorAll(".faq-item");
		faqItems.forEach((item) => {
			const question = item.querySelector(".faq-question");
			const answer = item.querySelector(".faq-answer");

			question?.addEventListener("click", () => {
				const isOpen = item.classList.contains("open");

				// Закрываем все
				faqItems.forEach((i) => {
					i.classList.remove("open");
					const a = i.querySelector(".faq-answer");
					if (a) a.style.maxHeight = null;
				});

				// Открываем текущий
				if (!isOpen) {
					item.classList.add("open");
					if (answer) {
						answer.style.maxHeight = answer.scrollHeight + "px";
					}

					// Отправляем статистику
					const faqId = question.dataset.id;
					sendStats("/api/stats/faq-click", { questionId: faqId });
					track("faq_open", { id: faqId, label: question.textContent.trim().slice(0, 200) });
				}
			});
		});
	}

	// ============ ЛАЙТБОКС ============
	function initLightbox() {
		const lightbox = document.getElementById("lightbox");
		if (!lightbox) return;

		const lightboxImg = lightbox.querySelector(".lightbox-image");
		const closeBtn = lightbox.querySelector(".lightbox-close");
		const prevBtn = lightbox.querySelector(".lightbox-prev");
		const nextBtn = lightbox.querySelector(".lightbox-next");

		let images = [];
		let currentIndex = 0;
		let onImageChange = null;
		let touchStartX = 0;
		let touchEndX = 0;

		// Функция открытия лайтбокса с набором фото.
		// onChange (необязательный) вызывается при открытии и каждой смене фото,
		// чтобы синхронизировать активное фото/миниатюры в исходной галерее.
		window.openLightbox = (imgArray, startIndex = 0, onChange = null) => {
			images = imgArray;
			currentIndex = startIndex;
			onImageChange = typeof onChange === "function" ? onChange : null;
			showLightboxImage();
			lightbox.classList.add("active");
		};

		function showLightboxImage() {
			if (lightboxImg && images[currentIndex]) {
				lightboxImg.src = images[currentIndex];
				if (onImageChange) onImageChange(currentIndex, images);
			}
		}

		function nextImage() {
			currentIndex = (currentIndex + 1) % images.length;
			showLightboxImage();
		}

		function prevImage() {
			currentIndex = (currentIndex - 1 + images.length) % images.length;
			showLightboxImage();
		}

		closeBtn?.addEventListener("click", () => {
			lightbox.classList.remove("active");
		});

		prevBtn?.addEventListener("click", prevImage);
		nextBtn?.addEventListener("click", nextImage);

		// Тач-свайпы для мобильных
		lightbox.addEventListener(
			"touchstart",
			(e) => {
				touchStartX = e.changedTouches[0].screenX;
			},
			{ passive: true },
		);

		lightbox.addEventListener(
			"touchend",
			(e) => {
				touchEndX = e.changedTouches[0].screenX;
				handleSwipe();
			},
			{ passive: true },
		);

		function handleSwipe() {
			const diff = touchStartX - touchEndX;
			if (Math.abs(diff) > 50) {
				if (diff > 0) {
					nextImage();
				} else {
					prevImage();
				}
			}
		}

		lightbox.addEventListener("click", (e) => {
			if (e.target === lightbox) {
				lightbox.classList.remove("active");
			}
		});

		document.addEventListener("keydown", (e) => {
			if (!lightbox.classList.contains("active")) return;
			if (e.key === "Escape") lightbox.classList.remove("active");
			if (e.key === "ArrowLeft") prevImage();
			if (e.key === "ArrowRight") nextImage();
		});
	}

	// ============ ПОРТФОЛИО ============
	function initPortfolio() {
		const catButtons = document.querySelectorAll(".portfolio-cat-btn");
		const categories = document.querySelectorAll(".portfolio-category");
		const lightbox = document.getElementById("portfolio-lightbox");
		const closeCategoryBtn = document.getElementById("portfolio-category-close");
		const hidePhotosTopBtn = document.getElementById("portfolio-category-close-top");
		const portfolioSection = document.getElementById("portfolio");

		if (!catButtons.length) return;

		// Загрузка фотографий категории по требованию
		function loadCategoryPhotos(categoryEl) {
			if (categoryEl.dataset.loaded === "true") return;
			let photos = [];
			try { photos = JSON.parse(categoryEl.dataset.photos || "[]"); } catch { photos = []; }
			categoryEl.innerHTML = photos
				.map(
					(photo, index) => `
					<div class="portfolio-item" data-src="${photo}" data-index="${index}">
						<img src="${photo}" alt="Фото работы ${index + 1}" loading="lazy">
					</div>`,
				)
				.join("");
			categoryEl.dataset.loaded = "true";
			bindPortfolioItems(categoryEl);
		}

		function bindPortfolioItems(categoryEl) {
			categoryEl.querySelectorAll(".portfolio-item").forEach((item) => {
				item.addEventListener("click", () => {
					const allItems = categoryEl.querySelectorAll(".portfolio-item");
					portfolioImages = Array.from(allItems).map((el) => el.dataset.src);
					portfolioIndex = parseInt(item.dataset.index) || 0;
					showPortfolioImage();
					portfolioLightbox?.classList.add("active");
				});
			});
		}

		let portfolioImages = [];
		let portfolioIndex = 0;
		let portfolioLightbox = lightbox;
		const portfolioLightboxImage = lightbox?.querySelector(".lightbox-image");

		function showPortfolioImage() {
			if (portfolioLightboxImage && portfolioImages[portfolioIndex]) {
				portfolioLightboxImage.src = portfolioImages[portfolioIndex];
				portfolioLightboxImage.alt = `Фото ${portfolioIndex + 1} из ${portfolioImages.length}`;
			}
		}

		// Переключение категорий
		catButtons.forEach((btn) => {
			btn.addEventListener("click", () => {
				const categoryId = btn.dataset.category;
				track("portfolio_open", { id: categoryId, label: btn.textContent.trim().slice(0, 200) });

				// Активируем кнопку
				catButtons.forEach((b) => b.classList.remove("active"));
				btn.classList.add("active");

				// Показываем нужную категорию и подгружаем её фото
				categories.forEach((cat) => {
					const isActive = cat.dataset.category === categoryId;
					cat.style.display = isActive ? "block" : "none";
					if (isActive) loadCategoryPhotos(cat);
				});

				setHideButtonsVisible(true);
			});
		});

		// Закрыть категорию - убрать фото, показать только карточки категорий
		function setHideButtonsVisible(isVisible) {
			if (closeCategoryBtn) closeCategoryBtn.hidden = !isVisible;
			if (hidePhotosTopBtn) hidePhotosTopBtn.hidden = !isVisible;
		}

		function hideCategoryPhotos() {
			categories.forEach((cat) => {
				cat.style.display = "none";
				cat.innerHTML = "";
				cat.dataset.loaded = "false";
			});
			catButtons.forEach((b) => b.classList.remove("active"));
			setHideButtonsVisible(false);
			portfolioSection?.scrollIntoView({ behavior: "smooth", block: "start" });
		}

		closeCategoryBtn?.addEventListener("click", hideCategoryPhotos);
		hidePhotosTopBtn?.addEventListener("click", () => {
			hideCategoryPhotos();
		});

		// Лайтбокс для фотографий
		if (lightbox) {
			const closeBtn = lightbox.querySelector(".lightbox-close");
			const prevBtn = lightbox.querySelector(".lightbox-prev");
			const nextBtn = lightbox.querySelector(".lightbox-next");

			let touchStartX = 0;
			let touchEndX = 0;

			function nextImage() {
				portfolioIndex = (portfolioIndex + 1) % portfolioImages.length;
				showPortfolioImage();
			}

			function prevImage() {
				portfolioIndex = (portfolioIndex - 1 + portfolioImages.length) % portfolioImages.length;
				showPortfolioImage();
			}

			// Кнопки навигации
			closeBtn?.addEventListener("click", () =>
				lightbox.classList.remove("active"),
			);
			prevBtn?.addEventListener("click", prevImage);
			nextBtn?.addEventListener("click", nextImage);

			// Закрытие по клику вне изображения
			lightbox.addEventListener("click", (e) => {
				if (e.target === lightbox) {
					lightbox.classList.remove("active");
				}
			});

			// Тач-свайпы
			lightbox.addEventListener(
				"touchstart",
				(e) => {
					touchStartX = e.changedTouches[0].screenX;
				},
				{ passive: true },
			);

			lightbox.addEventListener(
				"touchend",
				(e) => {
					touchEndX = e.changedTouches[0].screenX;
					const diff = touchStartX - touchEndX;
					if (Math.abs(diff) > 50) {
						if (diff > 0) nextImage();
						else prevImage();
					}
				},
				{ passive: true },
			);

			// Клавиатура
			document.addEventListener("keydown", (e) => {
				if (!lightbox.classList.contains("active")) return;
				if (e.key === "Escape") lightbox.classList.remove("active");
				if (e.key === "ArrowLeft") prevImage();
				if (e.key === "ArrowRight") nextImage();
			});
		}
	}

	// ============ МОДАЛЬНОЕ ОКНО ДЕСЕРТА ============
	function initModal() {
		const modal = document.getElementById("dessert-modal");
		if (!modal) return;

		const modalBody = modal.querySelector(".modal-body");
		const closeBtn = modal.querySelector(".modal-close");

		// Состояние для отслеживания текущего активного фото
		let currentActivePhotoIndex = 0;
		let currentDessertPhotos = [];
		let currentDessertId = null;
		let currentDessertName = "";

		// Открытие модалки по клику на карточку
		document.querySelectorAll(".dessert-card").forEach((card) => {
			card.addEventListener("click", (e) => {
				// Если кликнули на кнопку заказа - открываем поповер, не модалку
				if (e.target.closest('[data-action="order"]')) {
					const cardDessert = findDessert(card.dataset.id);
					if (cardDessert) currentOrderContext = dessertOrderContext(cardDessert);
					openContactPopover(e);
					return;
				}

				const dessert = findDessert(card.dataset.id);
				if (!dessert) return;

				// URL меняется через роутер; показ и аналитика — в applyRoute()
				navigate(dessertPath(dessert), { state: { route: "dessert" } });
			});
		});

		// Закрытие: через историю браузера, чтобы «Назад» вёл себя согласованно
		function requestCloseModal() {
			if (history.state?.route === "dessert") {
				history.back();
			} else {
				if (location.pathname !== "/catalog") history.replaceState({}, "", "/catalog");
				closeDessertModal();
			}
		}

		modalApi = {
			open: openDessertModal,
			close: closeDessertModal,
			isOpen: () => modal.classList.contains("active"),
			currentId: () => currentDessertId,
		};

		function openDessertModal(dessert) {
			currentActivePhotoIndex = 0;
			currentDessertPhotos = dessert.photos || [];
			currentDessertId = dessert.id;
			currentDessertName = dessert.name || "";

			// Формируем HTML модалки
			const photos = dessert.photos || [];
			const mainPhoto = photos[0] || dessert.image || "";

			// Миниатюры - показываем всегда, если есть хотя бы одно фото
			const thumbnailsHtml =
				photos.length > 0
					? photos
						.map(
							(p, i) => `
				<div class="modal-thumbnail ${i === 0 ? "active" : ""}" data-index="${i}" data-src="${p}">
					<img src="${p}" alt="${dessert.name}">
				</div>
			`,
						)
						.join("")
					: "";

			// Цена
			let priceHtml = `<span class="current-price">${dessert.price}${dessert.unit ? " " + dessert.unit : ""}</span>`;
			if (dessert.oldPrice) {
				priceHtml =
					`<span class="old-price">${dessert.oldPrice}</span> ` +
					priceHtml;
			}

			modalBody.innerHTML = `
				<div class="modal-dessert">
					<div class="modal-gallery">
						<div class="modal-main-image" id="modal-main-image">
							${mainPhoto ? `<img src="${mainPhoto}" alt="${dessert.name}" id="modal-main-img">` : ""}
						</div>
						${thumbnailsHtml ? `<div class="modal-thumbnails">${thumbnailsHtml}</div>` : ""}
					</div>
					<div class="modal-info">
						<h2>${dessert.name}</h2>
						<div class="modal-price">${priceHtml}</div>
						${dessert.priceNote ? `<div class="price-note">${dessert.priceNote}</div>` : ""}
						<div class="modal-description">${dessert.fullDescription || dessert.shortDescription || dessert.description || ""}</div>
						<button type="button" class="btn btn-primary btn-order" data-action="order">
							${siteData.settings.orderButtonText || "Заказать"}
						</button>
					</div>
				</div>
			`;

			// Обработчики
			initModalHandlers();

			modal.classList.add("active");
		}

		// Синхронизация главного фото и активной миниатюры с лайтбоксом
		function syncActivePhoto(index) {
			currentActivePhotoIndex = index;
			const mainImg = document.getElementById("modal-main-img");
			if (mainImg && currentDessertPhotos[index]) mainImg.src = currentDessertPhotos[index];
			document.querySelectorAll(".modal-thumbnail").forEach((t) => {
				t.classList.toggle("active", parseInt(t.dataset.index) === index);
			});
		}

		function initModalHandlers() {
			// Клик по главному фото - открываем лайтбокс
			const mainImg = document.getElementById("modal-main-img");
			mainImg?.addEventListener("click", () => {
				if (currentDessertPhotos.length > 0) {
					openLightbox(currentDessertPhotos, currentActivePhotoIndex, syncActivePhoto);
				}
			});

			// Клик по миниатюрам
			document.querySelectorAll(".modal-thumbnail").forEach((thumb) => {
				thumb.addEventListener("click", () => {
					const index = parseInt(thumb.dataset.index);
					const src = thumb.dataset.src;

					// Обновляем главное фото
					const mainImg = document.getElementById("modal-main-img");
					if (mainImg) mainImg.src = src;

					// Обновляем активную миниатюру
					document
						.querySelectorAll(".modal-thumbnail")
						.forEach((t) => t.classList.remove("active"));
					thumb.classList.add("active");

					currentActivePhotoIndex = index;
				});
			});

			// Кнопка заказа - сначала закрываем модалку, потом открываем поповер
			document
				.querySelector(".modal-dessert .btn-order")
				?.addEventListener("click", (e) => {
					e.preventDefault();
					e.stopPropagation();
					track("order_click", { id: String(currentDessertId ?? ""), label: currentDessertName });
					currentOrderContext = dessertOrderContext({
						id: currentDessertId,
						name: currentDessertName,
						slug: findDessert(currentDessertId)?.slug,
					});
					// Сначала закрываем модалку
					requestCloseModal();
					// Затем открываем поповер с небольшой задержкой
					setTimeout(() => {
						openContactPopoverDirect();
					}, 50);
				});
		}

		// Закрытие модального окна - сбрасываем состояние
		function closeDessertModal() {
			modal.classList.remove("active");
			currentActivePhotoIndex = 0;
			currentDessertPhotos = [];
		}

		closeBtn?.addEventListener("click", requestCloseModal);

		modal.addEventListener("click", (e) => {
			if (e.target === modal) {
				requestCloseModal();
			}
		});

		document.addEventListener("keydown", (e) => {
			if (e.key === "Escape" && modal.classList.contains("active")) {
				requestCloseModal();
			}
		});
	}

	function findDessert(id) {
		if (!siteData?.catalog) return null;
		for (const cat of siteData.catalog) {
			const dessert = cat.desserts?.find((d) => d.id === id);
			if (dessert) return dessert;
		}
		return null;
	}

	function openContactPopover(e) {
		const contactPopover = document.getElementById("contact-popover");
		if (!contactPopover) return;
		if (e) {
			e.preventDefault();
			e.stopPropagation();
			e.stopImmediatePropagation();
		}
		renderOrderContextInPopover();
		// Используем setTimeout чтобы глобальный обработчик не закрыл поповер сразу
		setTimeout(() => {
			contactPopover.classList.add("active");
		}, 10);
	}

	// Прямое открытие поповера (без event propagation)
	function openContactPopoverDirect() {
		const contactPopover = document.getElementById("contact-popover");
		if (contactPopover) {
			renderOrderContextInPopover();
			contactPopover.classList.add("active");
		}
	}

	// ============ КОНТЕКСТ ЗАКАЗА В ПОПОВЕРЕ КОНТАКТОВ ============
	// Текущий выбранный десерт: { name, url }. null — заказ без контекста.
	let currentOrderContext = null;
	// Исходные href каналов, чтобы не накапливать query-параметры prefilled-сообщения
	const channelOriginalHref = new WeakMap();

	// Собирает контекст заказа из десерта: название и абсолютная ссылка на карточку
	function dessertOrderContext(dessert) {
		if (!dessert || !dessert.name) return null;
		const slug = dessert.slug || slugify(dessert.name);
		const url = `${location.origin}/catalog/${encodeURIComponent(slug)}`;
		return { name: dessert.name, url };
	}

	// Текст сообщения для каналов и кнопки «Скопировать данные заказа»
	function buildOrderMessage() {
		if (!currentOrderContext) return "";
		return `Здравствуйте! Хочу заказать: ${currentOrderContext.name}\n${currentOrderContext.url}`;
	}

	// Добавляет параметр к URL, учитывая уже существующую query-строку
	function appendQuery(url, key, value) {
		const encoded = encodeURIComponent(value);
		const sep = url.includes("?") ? "&" : "?";
		return `${url}${sep}${key}=${encoded}`;
	}

	// Каналы, поддерживающие предварительное заполнение сообщения в ссылке.
	// Для остальных оставляем исходную ссылку и делаем ставку на кнопку копирования.
	const PREFILL_CHANNELS = {
		whatsapp: (url, text) => appendQuery(url, "text", text),
		vk: (url, text) => appendQuery(url, "message", text),
	};

	// Обновляет поповер под текущий контекст заказа: показывает блок заказа,
	// наполняет поддерживаемые каналы prefilled-сообщением, остальные оставляет как есть.
	function renderOrderContextInPopover() {
		const contactPopover = document.getElementById("contact-popover");
		if (!contactPopover) return;

		const orderBox = contactPopover.querySelector("#contact-popover-order");
		const orderName = contactPopover.querySelector("#contact-popover-order-name");

		const chatLinks = contactPopover.querySelectorAll("a[data-platform]");
		const message = buildOrderMessage();

		chatLinks.forEach((link) => {
			const platform = link.dataset.platform;
			if (!channelOriginalHref.has(link)) channelOriginalHref.set(link, link.getAttribute("href") || "");
			const original = channelOriginalHref.get(link);
			const prefill = PREFILL_CHANNELS[platform];
			if (message && prefill && original) {
				link.setAttribute("href", prefill(original, message));
			} else {
				link.setAttribute("href", original);
			}
		});

		if (currentOrderContext && orderBox && orderName) {
			orderName.textContent = currentOrderContext.name;
			orderBox.hidden = false;
		} else if (orderBox) {
			orderBox.hidden = true;
		}
	}

	// Копирует данные заказа в буфер обмена с запасным вариантом
	async function copyOrderData(btn) {
		const message = buildOrderMessage();
		if (!message) return;
		try {
			if (navigator.clipboard && navigator.clipboard.writeText) {
				await navigator.clipboard.writeText(message);
			} else {
				const ta = document.createElement("textarea");
				ta.value = message;
				ta.style.position = "fixed";
				ta.style.opacity = "0";
				document.body.appendChild(ta);
				ta.select();
				document.execCommand("copy");
				document.body.removeChild(ta);
			}
			if (btn) {
				const original = btn.textContent;
				btn.textContent = "Скопировано";
				btn.classList.add("copied");
				setTimeout(() => {
					btn.textContent = original;
					btn.classList.remove("copied");
				}, 2000);
			}
		} catch (err) {
			// Копирование недоступно — сообщение остаётся видимым на кнопке канала
		}
	}

	// ============ КНОПКА НАВЕРХ ============
	function initScrollTop() {
		const btn = document.querySelector(".scroll-top");
		if (!btn) return;

		window.addEventListener("scroll", () => {
			btn.classList.toggle("visible", window.scrollY > 500);
		});

		btn.addEventListener("click", () => {
			window.scrollTo({ top: 0, behavior: "smooth" });
		});
	}

	// ============ РОУТИНГ (SPA) ============
	const ROUTE_SECTIONS = ["catalog", "promo", "portfolio", "faq", "reviews", "about", "contacts"];
	let modalApi = null;
	let routing = false; // true, пока роутер сам кликает по элементам

	// Тот же алгоритм, что utils/slugify.js на сервере
	function slugify(text) {
		const map = {
			а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "j",
			к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f",
			х: "h", ц: "c", ч: "ch", ш: "sh", щ: "shch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
		};
		return String(text)
			.toLowerCase()
			.trim()
			.replace(/\s+/g, "-")
			.replace(/-+/g, "-")
			.replace(/[^a-zа-яё0-9-]/g, "")
			.replace(/[а-яё]/g, (ch) => map[ch] ?? ch);
	}

	function dessertPath(dessert) {
		return `/catalog/${encodeURIComponent(dessert.slug)}`;
	}

	function findDessertBySlug(slug) {
		for (const cat of siteData?.catalog || []) {
			const dessert = cat.desserts?.find((d) => d.slug === slug);
			if (dessert) return { dessert, catId: cat.id };
		}
		return null;
	}

	function parseRoute(pathname) {
		const [section = "", sub = ""] = pathname
			.split("/")
			.filter(Boolean)
			.map((p) => { try { return decodeURIComponent(p); } catch { return p; } });
		return { section, sub };
	}

	// pushState + применение маршрута (без перезагрузки страницы)
	function navigate(url, { replace = false, state = {} } = {}) {
		if (url !== location.pathname + location.search) {
			history[replace ? "replaceState" : "pushState"](state, "", url);
		}
		applyRoute();
	}

	// Приводит страницу в соответствие с текущим адресом (идемпотентно, историю не пишет)
	function applyRoute() {
		const { section, sub } = parseRoute(location.pathname);
		const modalWasOpen = !!modalApi?.isOpen();

		if (section === "catalog" && sub) {
			const found = findDessertBySlug(sub);
			if (!found) return navigate("/catalog", { replace: true });

			const activeTab = document.querySelector(".catalog-tabs .tab-btn.active");
			if (activeTab?.dataset.category !== found.catId) showCategory(found.catId);

			if (!modalWasOpen || modalApi.currentId() !== found.dessert.id) {
				track("catalog_view", {}, "catalog_view");
				sendStats(`/api/stats/dessert/${found.dessert.id}/view`);
				track("dessert_open", { id: found.dessert.id, label: found.dessert.name });
				modalApi?.open(found.dessert);
			}
			document
				.querySelector(`.dessert-card[data-id="${found.dessert.id}"]`)
				?.scrollIntoView({ behavior: "smooth", block: "center" });
			return;
		}

		if (modalWasOpen) modalApi.close();

		if (!section) {
			if (!modalWasOpen) window.scrollTo({ top: 0, behavior: "smooth" });
			return;
		}
		if (!ROUTE_SECTIONS.includes(section)) return;

		if (section === "catalog") track("catalog_view", {}, "catalog_view");
		if (section === "portfolio" && sub) {
			const btn = [...document.querySelectorAll(".portfolio-cat-btn")].find(
				(b) => slugify(b.querySelector(".portfolio-cat-name")?.textContent || "") === sub,
			);
			if (btn && !btn.classList.contains("active")) {
				routing = true;
				btn.click();
				routing = false;
			}
		}
		// Закрытие карточки кнопкой «Назад» не должно прокручивать страницу
		if (!modalWasOpen) {
			document.getElementById(section)?.scrollIntoView({ behavior: "smooth", block: "start" });
		}
	}

	function initRouting() {
		// Ссылки навигации — через pushState
		document.addEventListener("click", (e) => {
			const link = e.target.closest("a[href^='/']");
			if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
			if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
			const { section } = parseRoute(new URL(link.href, location.origin).pathname);
			if (section && !ROUTE_SECTIONS.includes(section)) return; // /admin и т.п.
			e.preventDefault();
			navigate(link.getAttribute("href"));
		});

		// Категории портфолио меняют адрес на /portfolio/<slug>
		document.querySelectorAll(".portfolio-cat-btn").forEach((btn) =>
			btn.addEventListener("click", () => {
				if (routing) return;
				const name = btn.querySelector(".portfolio-cat-name")?.textContent || "";
				const url = `/portfolio/${encodeURIComponent(slugify(name))}`;
				if (location.pathname !== url) history.pushState({}, "", url);
			}),
		);
		document
			.querySelectorAll("#portfolio-category-close, #portfolio-category-close-top")
			.forEach((btn) =>
				btn.addEventListener("click", () => {
					if (location.pathname !== "/portfolio") history.replaceState({}, "", "/portfolio");
				}),
			);

		// Назад/Вперёд
		window.addEventListener("popstate", applyRoute);

		// Старые хэш-ссылки: /#catalog -> /catalog
		const handleLegacyHash = () => {
			const id = location.hash.replace(/^#/, "");
			if (!id || !ROUTE_SECTIONS.includes(id)) return false;
			history.replaceState({}, "", `/${id}`);
			applyRoute();
			return true;
		};
		window.addEventListener("hashchange", handleLegacyHash);
		if (!handleLegacyHash()) applyRoute();
	}

	// ============ ТРЕКИНГ КЛИКОВ ПО СВЯЗИ ============
	function initContactTracking() {
		// WhatsApp
		document.querySelectorAll('[data-stats*="whatsapp"]').forEach((btn) => {
			btn.addEventListener("click", () => {
				sendStats("/api/stats/click", { type: "chat", target: "whatsapp" });
			});
		});

		// Telegram
		document.querySelectorAll('[data-stats*="telegram"]').forEach((btn) => {
			btn.addEventListener("click", () => {
				sendStats("/api/stats/click", { type: "chat", target: "telegram" });
			});
		});

		// VK
		document.querySelectorAll('[data-stats*="vk"]').forEach((btn) => {
			btn.addEventListener("click", () => {
				sendStats("/api/stats/click", { type: "chat", target: "vk" });
			});
		});

		// Instagram
		document.querySelectorAll('[data-stats*="instagram"]').forEach((btn) => {
			btn.addEventListener("click", () => {
				sendStats("/api/stats/click", { type: "chat", target: "instagram" });
			});
		});

		// OK
		document.querySelectorAll('[data-stats*="ok"]').forEach((btn) => {
			btn.addEventListener("click", () => {
				sendStats("/api/stats/click", { type: "chat", target: "ok" });
			});
		});

		// MAX
		document.querySelectorAll('[data-stats*="max"]').forEach((btn) => {
			btn.addEventListener("click", () => {
				sendStats("/api/stats/click", { type: "chat", target: "max" });
			});
		});

		// Телефон
		document.querySelectorAll('[data-stats*="phone"]').forEach((btn) => {
			btn.addEventListener("click", () => {
				const target = btn.dataset.stats.includes("footer")
					? "footer"
					: "popover";
				sendStats("/api/stats/click", { type: "phone", target });
			});
		});

		// Промо
		document.querySelectorAll('[data-stats="promo-click"]').forEach((btn) => {
			btn.addEventListener("click", () => {
				sendStats("/api/stats/promo-click");
			});
		});

		// Заказ (клик по кнопке)
		document.querySelectorAll('[data-action="order"]').forEach((btn) => {
			btn.addEventListener("click", () => {
				const card = btn.closest(".dessert-card");
				track("order_click", { id: card?.dataset.id, label: btn.dataset.name });
				sendStats("/api/stats/order-click");
			});
		});
	}

	// ============ ПОПОВЕР КОНТАКТОВ ============
	function initContactPopover() {
		const contactBtn = document.getElementById("contact-btn");
		const contactPopover = document.getElementById("contact-popover");
		const closeBtn = document.getElementById("contact-popover-close");

		if (!contactBtn || !contactPopover) return;

		// Открытие поповера
		document.querySelector('[data-open-contact][data-stats="promo-click"]')?.addEventListener("click", (e) => {
			currentOrderContext = null;
			openContactPopover(e);
		});

		contactBtn.addEventListener("click", (e) => {
			e.preventDefault();
			e.stopPropagation();
			// Общая кнопка «Связаться» — заказ без конкретного десерта
			currentOrderContext = null;
			renderOrderContextInPopover();
			contactPopover.classList.toggle("active");
			sendStats("/api/stats/click", { type: "phone", target: "popover" });
		});

		// Копирование данных заказа
		contactPopover.querySelector("#contact-copy-btn")?.addEventListener("click", (e) => {
			e.preventDefault();
			copyOrderData(e.currentTarget);
		});

		// Закрытие поповера
		closeBtn?.addEventListener("click", () => {
			contactPopover.classList.remove("active");
		});

		// Закрытие при клике вне поповера
		document.addEventListener("click", (e) => {
			// Игнорируем клики по кнопкам открытия поповера
			if (e.target.closest('[data-action="order"]')) return;
			if (
				!contactPopover.contains(e.target) &&
				!contactBtn.contains(e.target)
			) {
				contactPopover.classList.remove("active");
			}
		});

		// Закрытие по Escape
		document.addEventListener("keydown", (e) => {
			if (e.key === "Escape" && contactPopover.classList.contains("active")) {
				contactPopover.classList.remove("active");
			}
		});
	}

	function initMobileMenu() {
		const toggle = document.getElementById("mobile-menu-toggle");
		const nav = document.getElementById("site-nav");
		if (!toggle || !nav) return;

		const closeMenu = () => {
			nav.classList.remove("open");
			toggle.setAttribute("aria-expanded", "false");
			toggle.setAttribute("aria-label", "Открыть меню");
		};

		toggle.addEventListener("click", () => {
			const isOpen = nav.classList.toggle("open");
			toggle.setAttribute("aria-expanded", String(isOpen));
			toggle.setAttribute("aria-label", isOpen ? "Закрыть меню" : "Открыть меню");
		});
		nav.querySelectorAll("a").forEach((link) => link.addEventListener("click", closeMenu));
		document.addEventListener("click", (event) => {
			if (!nav.contains(event.target) && !toggle.contains(event.target)) closeMenu();
		});
		document.addEventListener("keydown", (event) => {
			if (event.key === "Escape") closeMenu();
		});
	}

	// ============ ТРЕКИНГ СТАТИСТИКИ ============
	function initStatsTracking() {
		// Отправка событий scroll (для аналитики глубины просмотра)
		let scrollDepth = 0;
		window.addEventListener(
			"scroll",
			throttle(() => {
				const newDepth = Math.floor(
					window.scrollY / (document.body.offsetHeight / 4),
				);
				if (newDepth > scrollDepth) {
					scrollDepth = newDepth;
				}
			}, 1000),
		);
	}

	function sendQualityVisit() {
		sendStats("/api/stats/quality-visit", {
			referer: document.referrer || "direct",
		});
	}

	// ============ АНАЛИТИКА (отдельно от старой статистики) ============
	const AN_URL = "/api/analytics/events";
	const AN_VISIT_KEY = "an_visit";
	const AN_QUEUE_KEY = "an_queue";
	const AN_VISIT_TTL = 30 * 60 * 1000;
	const anOnce = new Set(); // дедупликация в рамках визита

	function anLoad(key, fallback) {
		try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
	}
	function anSave(key, value) {
		try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
	}

	// Возвращает текущий визит; если истёк (30 минут) — создаёт новый и пишет событие visit
	function anVisit() {
		const now = Date.now();
		let visit = anLoad(AN_VISIT_KEY, null);
		if (!visit || !visit.id || now - visit.ts > AN_VISIT_TTL) {
			visit = { id: now.toString(36) + Math.random().toString(36).slice(2, 10), ts: now };
			anSave(AN_VISIT_KEY, visit);
			anOnce.clear();
			anSend({ type: "visit", visitId: visit.id, ts: now });
		}
		return visit;
	}

	function anEnqueue(events) {
		anSave(AN_QUEUE_KEY, anLoad(AN_QUEUE_KEY, []).concat(events));
	}

	async function anSend(event) {
		try {
			const res = await fetch(AN_URL, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(event),
				keepalive: true,
			});
			if (!res.ok) throw new Error("status " + res.status);
		} catch {
			anEnqueue([event]); // сервер недоступен — досылаем при следующем визите
		}
	}

	// Досылка накопленных событий
	async function anFlush() {
		const queue = anLoad(AN_QUEUE_KEY, []);
		if (!queue.length) return;
		anSave(AN_QUEUE_KEY, []);
		try {
			const res = await fetch(AN_URL, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(queue),
			});
			if (!res.ok) throw new Error("status " + res.status);
		} catch {
			anEnqueue(queue);
		}
	}

	// once — ключ дедупликации в рамках визита (напр. "reviews_view")
	function track(type, data = {}, once) {
		const visit = anVisit();
		if (once) {
			const key = once + ":" + visit.id;
			if (anOnce.has(key)) return;
			anOnce.add(key);
		}
		anSend({ type, visitId: visit.id, ts: Date.now(), ...data });
	}

	function initAnalytics() {
		anFlush();
		anVisit();

		// Каталог: секция стала видимой или клик по якорю
		const catalog = document.getElementById("catalog");
		const trackCatalog = () => track("catalog_view", {}, "catalog_view");
		if (catalog && "IntersectionObserver" in window) {
			const io = new IntersectionObserver((entries) => {
				if (entries.some((e) => e.isIntersecting)) {
					trackCatalog();
					io.disconnect();
				}
			}, { threshold: 0.2 });
			io.observe(catalog);
		}
		document.querySelectorAll('a[href="/catalog"]').forEach((a) => a.addEventListener("click", trackCatalog));

		// Контакты: чаты/каналы соцсетей и телефон
		document.addEventListener("click", (e) => {
			const link = e.target.closest("a[data-platform], a[href^='tel:']");
			if (!link) return;
			if (link.dataset.platform) {
				const kind = (link.dataset.stats || "").startsWith("chat-") ? "chat" : "channel";
				track("contact_click", { kind, network: link.dataset.platform });
			} else {
				track("contact_click", { kind: "phone", network: "phone" });
			}
		}, true);

		// Промо: клик по кнопке (клик по фото — в initPromoGallery)
		document.querySelectorAll('[data-stats="promo-click"]').forEach((btn) =>
			btn.addEventListener("click", () => track("promo_click"), true)); // capture: старый обработчик гасит всплытие
	}

	// ============ УТИЛИТЫ ============
	async function sendStats(url, data = {}) {
		try {
			await fetch(url, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(data),
			});
		} catch (err) {
			// Silently fail
		}
	}

	function throttle(fn, delay) {
		let lastCall = 0;
		return function (...args) {
			const now = Date.now();
			if (now - lastCall >= delay) {
				lastCall = now;
				fn.apply(this, args);
			}
		};
	}

	// ============ ЗАПУСК ============
	// Актуализация года в копирайте независимо от загрузки данных API
	// (работает и на главной, и при прямом заходе на /catalog/<slug>)
	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", updateCopyrightYear);
		document.addEventListener("DOMContentLoaded", init);
	} else {
		updateCopyrightYear();
		init();
	}
})();
