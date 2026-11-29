# Архитектура konditer

Область обзора — только текущий проект `konditer/`, без соседних копий и истории Git. Анализ статический: приложение не запускалось, так как при старте оно может записывать данные и пересобирать публичную страницу.

## 1. Дерево и точки входа

```text
konditer/
├── .git/                         # метаданные репозитория
├── .gitignore
├── README.md
├── package.json, package-lock.json
├── config.js, server.js
├── node_modules/                 # локальные зависимости
├── data/
│   ├── database.json             # контент, настройки, агрегаты
│   └── analytics.json            # журнал событий
├── backups/                      # локальные ZIP; в снимке только .gitkeep
├── public/
│   ├── index.html, template.html  # сгенерированная страница и исходник EJS
│   ├── script.js, style.css, 404.html, site.webmanifest
│   ├── tmp-probe.html             # назначение требует уточнения
│   ├── admin/                    # index.html, admin.js, admin.css
│   ├── images/social/            # SVG социальных сетей
│   └── img/
│       ├── placeholder.svg
│       ├── qr/
│       └── uploads/              # about, desserts, logo, portfolio, reviews
└── utils/
    ├── renderer.js, socialIcons.js
    ├── slugify.js, imageConverter.js
    └── backup.js
```

- [`package.json`](package.json:5): `npm start` запускает [`server.js`](server.js:1412). Тот настраивает Express, создаёт каталоги, регистрирует маршруты и cron. При старте дополняет поля каталога, нормализует slug, записывает JSON и рендерит главную.
- [`config.js`](config.js): порт по умолчанию 3002, каталоги данных и файлов, пароль админки, лимиты загрузок. Для прогона нужен рабочий каталог проекта: раздача статики использует относительный путь.
- [`public/template.html`](public/template.html) — источник публичной разметки, [`public/index.html`](public/index.html) — результат генерации, [`public/script.js`](public/script.js) — запуск клиентских сценариев. Ручные правки в сгенерированной странице перезапишутся.
- [`public/admin/index.html`](public/admin/index.html) и [`public/admin/admin.js`](public/admin/admin.js:12) — вход в админку, проверка сессии, загрузка данных, редактирование разделов, файлов, аналитики и бэкапов. Сервер отдаёт оболочку как статику; закрытые API проверяют авторизацию отдельно.

## 2. Стек и развёртывание

| Слой | Технологии |
| --- | --- |
| Сервер | Node.js, JavaScript CommonJS, Express 4, cookie-parser; файлы через Node.js fs |
| Витрина | EJS 3 → статический HTML, CSS и Vanilla JS; клиентская навигация через History API |
| Админка | HTML/CSS/Vanilla JS; Cropper.js 1.6.2, SortableJS 1.15.0, Chart.js 4.4.0 с CDN |
| Медиа | Multer 1.x, Sharp 0.33 для WebP, SVG-иконки; qrcode объявлен как зависимость, просмотренные QR-эндпоинты работают с загруженными файлами |
| Данные, фоновые задачи | JSON без СУБД и ORM; node-cron 3 и archiver 6 для ZIP |

[`package-lock.json`](package-lock.json) фиксирует версии; отдельные frontend-сборка, тестовый npm-скрипт, Docker-конфиги, шаблон окружения, Composer и Python-конфиги в корне не обнаружены. Для среды выбирать поддерживаемую LTS Node.js, совместимую с Sharp. В [`README.md`](README.md:68) описаны PM2 и Nginx, но пример проксирует на 3001 вместо 3002 из конфигурации; фактическое развёртывание, HTTPS и рабочая версия Node.js требуют уточнения. Наличие webmanifest само по себе не подтверждает офлайн-режим.

## 3. Модули и потоки данных

```mermaid
flowchart LR
  Admin[Админка] -->|HTTP API| Server[Express]
  Browser[Витрина] -->|HTML и JSON| Server
  Browser -->|События| Server
  Server -->|Чтение и запись| DB[Контент и агрегаты JSON]
  Server -->|Запись и чтение| Events[Журнал событий JSON]
  Server -->|Изменение контента| Render[Рендер EJS]
  Render -->|Статический HTML| Server
  Server -->|Sharp и файловая система| Media[Загрузки и QR]
  Server -->|Ручной запуск или cron| ZIP[Локальные ZIP]
  DB --> ZIP
  Events --> ZIP
  Media --> ZIP
```

- **Витрина:** сервер отдаёт подготовленный HTML; скрипт запрашивает `/api/data`, обрабатывает категории, карточки и галереи, FAQ, контакты и прямые ссылки. Заказ ведёт к контактам; отдельная модель заказов или оплаты не обнаружена. Серверный рендер, API и маршруты используют не полностью одинаковые правила доступности: при изменениях проверять все три пути.
- **Редактирование:** админка загружает документ; типичная запись раздела — принять JSON, записать его в файл и вызвать [`renderIndex()`](utils/renderer.js:11). При ошибке рендера данные могут уже быть записаны. [`socialIcons.js`](utils/socialIcons.js) подставляет SVG, [`slugify.js`](utils/slugify.js) поддерживает уникальные slug десертов и историю старых адресов.
- **Медиа:** активная загрузка реализована напрямую через Sharp в [`server.js`](server.js:377), а [`imageConverter.js`](utils/imageConverter.js) — отдельная утилита. Сначала upload возвращает URL; далее клиент сохраняет ссылку в нужном разделе. Промо отправляет папку `about`, сервер не предусматривает `promo`. Статический рендер берёт готовые URL из `promo.images`.
- **Аналитика:** новый журнал событий используется для отчётов по блокам; рядом работают исторические агрегаты `stats` и `visits`. Сброс агрегатов не означает удаление событий, а CSV строится по агрегатам.
- **Бэкапы:** рабочая реализация в [`server.js`](server.js:1182), отдельный [`utils/backup.js`](utils/backup.js) не подключён этим входом. Список строится из ZIP на диске, не из БД. Архив содержит контент, журнал при наличии, загрузки и QR. Ротация оставляет четыре свежих ZIP; cron запускается по воскресеньям в 03:00, часовой пояс процесса требует уточнения. Штатный API восстановления не найден.

## 4. Логическая модель хранения

SQL-таблиц, внешних ключей и отдельной формальной схемы нет. Связи представлены вложенностью, идентификаторами и URL файлов.

| Хранилище / ключ | Содержимое и связи |
| --- | --- |
| [`database.json`](data/database.json) → `settings`, `hero`, `siteTexts` | Название сайта, оформление, контакты и соцсети; содержимое первого экрана и подписи. Логотип и фон — ссылки на медиа. |
| `catalog[]` → `desserts[]` | Категория содержит несколько десертов; категории и позиции различаются по `id`. Десерт имеет `slug`, `oldSlugs[]`, цену, описание, фото, порядок и флаги доступности/архива. |
| `portfolio.categories[]` → `photos[]` | Вложенные галереи с `id`, порядком и видимостью; URL категории выводится из названия. |
| `promo`, `about`, `faq[]`, `reviews[]` | Промо хранит флаг включения и упорядоченные `images[]`; блок «Обо мне» — текст и фото; FAQ и отзывы — элементы с идентификаторами и видимостью. |
| `sections[]`, заголовки разделов, `reviewsVisible` | Порядок секций, переопределения заголовков и видимость отзывов. |
| `stats`, `visits` | Встроенные счётчики по датам, типам, устройствам и объектам; привязка к `id` логическая. |
| [`analytics.json`](data/analytics.json) | Массив событий с `type`, `visitId`, `ts` в мс; опционально `id`, `label`, `kind`, `network`, `device`, `blocks`. Показ названий десертов, FAQ и портфолио обогащается по `id` из основного JSON. |
| `backups/` | Имена, размеры и даты ZIP вычисляются по файловой системе. Удалённые архивы не найдены в локальной папке, поиск по обоим JSON не выявил ссылок на ZIP или ключей бэкапов. Это не заключение о копии на сервере. |

В локальном срезе каталог и отзывы пусты. Два пути промо в [`database.json`](data/database.json:67) указывают на `uploads/about`; соответствующих файлов в локальной папке нет. Источник оригиналов требует уточнения. Для сценариев с заполненным каталогом нужны тестовые данные на отдельной копии.

## 5. Карта HTTP API

Группы в фигурных скобках ниже — перечисления реальных путей, не параметры. Закрытые операции проверяют сессию и обычно возвращают 401 при её отсутствии. Успешные изменения обычно возвращают JSON с `success: true`; удаление, загрузка и валидация могут возвращать 400, 404 или 500 в зависимости от маршрута.

| Доступ / метод | Маршрут | Вход → результат |
| --- | --- | --- |
| Публичный POST | `/api/login` | `password` → подтверждение и cookie либо 401 |
| Публичные POST, GET | `/api/logout`, `/api/check-auth` | Удалить cookie; получить `authenticated` |
| Публичный GET | `/api/data` | Снимок документа с фильтрацией архивных десертов и скрытых/архивных категорий портфолио |
| Админ GET | `/api/admin/data` | Полный документ |
| Админ PUT | `/api/admin/{settings,hero,about,promo,faq,reviews,catalog,portfolio,sections}` | Тело заменяет соответствующий раздел; обновление каталога нормализует slug |
| Админ PUT | `/api/admin/{about-settings,faq-settings,reviews-settings,section-titles,color-preset}` | Обновление тематических настроек, названий, видимости или палитры |
| Админ POST | `/api/admin/upload`, `/api/admin/upload-qr` | Multipart: `file` и `folder` (необязательный `oldPath`) либо `file` и `type` (`telegram`/`max`); результат `url` |
| Админ DELETE | `/api/admin/file`, `/api/settings/logo-image`, `/api/settings/about-photo`, `/api/admin/hero-background`, `/api/admin/settings/qr/:type` | Удаление файла или указанных ссылок; универсальный маршрут принимает `path` в теле |
| Админ DELETE | `/api/admin/desserts/:id`, `/api/admin/desserts/:id/photos/:photoIndex`, `/api/admin/portfolio/:catId`, `/api/admin/reviews/:id`, `/api/admin/promo/images/:index` | Удаление сущности или изображения; для промо возвращается обновлённый список |
| Админ POST | `/api/desserts/reorder`, `/api/portfolio/categories/reorder`, `/api/promo/reorder` | `orderedIds` (для десертов ещё `categoryId`) или `orderedImages` для промо |
| Админ POST | `/api/desserts/bulk-update` | `ids` и действие `archive`, `unarchive`, `hide` или `show` |
| Публичный POST | `/api/analytics/events` | Событие или массив, до 200 элементов обрабатываются за запрос → `saved` или `skipped` |
| Публичный POST | `/api/stats/{dessert/:id/view,click,portfolio/:id/view,reviews/view,catalog-view,order-click,promo-click,faq-click,quality-visit}` | Обновление старых счётчиков; для клика — `type`/`target`, для FAQ — `questionId`, для визита — `referer` |
| Публичный GET | `/api/stats/{clicks,phone-clicks,visits,desserts,portfolio,reviews,faq-clicks,promo-clicks,funnel}` | Соответствующий агрегат |
| Админ GET | `/api/admin/stats`, `/api/admin/analytics-events`, `/api/analytics/export` | Агрегаты и визиты; события и справочники названий; CSV по агрегатам |
| Админ POST | `/api/admin/analytics-delete`, `/api/stats/reset` | Очистка блока событий в диапазоне `from` включительно, `to` исключительно, либо сброс агрегатов |
| Админ GET, POST, GET | `/api/backup/list`, `/api/backup/create`, `/api/backup/download/:filename` | Список `{name,size,date}`, создание ZIP с `filename`, скачивание файла |

Страницы: `/` и `/catalog`, `/promo`, `/portfolio`, `/faq`, `/reviews`, `/about`, `/contacts` отдают общую страницу; `/catalog/:slug` проверяет доступность десерта, перенаправляет прежний slug через 301 либо отдаёт 404. `/portfolio/:category` проверяет видимую неархивную категорию по slug. `/admin/` — оболочка админки; `/robots.txt` и `/sitemap.xml` — SEO. Неизвестные маршруты API возвращают JSON-ошибку.

## 6. Ограничения и вопросы перед выпуском

- JSON переписывается целиком без транзакций; параллельная работа нескольких процессов и сохранность при сбое записи не подтверждены. Тестировать миграции на копии содержимого вместе с медиа.
- До публикации проверить конфигурацию авторизации: не хранить действующий пароль в репозитории, использовать проверяемые сервером сессии и HTTPS. Публичную выдачу данных ограничить явным набором полей вместо выдачи почти всего документа. Проверить зависимости загрузки и допустимые границы операций с файлами.
- Уточнить состояние среды размещения, назначение [`tmp-probe.html`](public/tmp-probe.html), наличие оригиналов промо и процедуру восстановления из ZIP. В `.gitignore` исключены архивы и загруженные медиа: перенос одного репозитория не переносит эти файлы.
