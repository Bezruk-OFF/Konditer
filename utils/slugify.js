/**
 * Преобразует текст в slug ( URL-дружелюбную строку)
 * @param {string} text - Исходный текст
 * @returns {string} Slug
 */
function slugify(text) {
  return text
    .toString()
    .toLowerCase()
    .trim()
    // Заменяем пробелы и дефисы
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    // Удаляем все небуквенно-цифровые символы (кроме дефисов)
    .replace(/[^a-zа-яё0-9-]/g, '')
    // Транслитерация русских букв
    .replace(/[а-яё]/g, (char) => {
      const map = {
        'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e',
        'ё': 'e', 'ж': 'zh', 'з': 'z', 'и': 'i', 'й': 'j', 'к': 'k',
        'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r',
        'с': 's', 'т': 't', 'у': 'u', 'ф': 'f', 'х': 'h', 'ц': 'c',
        'ч': 'ch', 'ш': 'sh', 'щ': 'shch', 'ъ': '', 'ы': 'y', 'ь': '',
        'э': 'e', 'ю': 'yu', 'я': 'ya'
      };
      return map[char] || char;
    });
}

/**
 * Приводит slug всех десертов каталога к актуальному виду:
 * slug = slugify(name), уникальный по всему каталогу (суффикс -2, -3...).
 * Прежние slug сохраняются в dessert.oldSlugs для редиректов.
 * @param {Array} catalog - db.catalog
 * @returns {boolean} true, если что-то изменилось
 */
function syncDessertSlugs(catalog) {
  const desserts = [];
  (catalog || []).forEach((cat) => (cat.desserts || []).forEach((d) => desserts.push(d)));

  const taken = new Set();
  let changed = false;

  desserts.forEach((d) => {
    const base = slugify(d.name || '').replace(/^-+|-+$/g, '') || `dessert-${d.id}`;
    let slug = base;
    let n = 2;
    while (taken.has(slug)) slug = `${base}-${n++}`;
    taken.add(slug);

    if (d.slug !== slug) {
      if (d.slug) {
        d.oldSlugs = Array.isArray(d.oldSlugs) ? d.oldSlugs : [];
        if (!d.oldSlugs.includes(d.slug)) d.oldSlugs.push(d.slug);
      }
      d.slug = slug;
      changed = true;
    }
    if (Array.isArray(d.oldSlugs)) {
      const before = d.oldSlugs.length;
      d.oldSlugs = d.oldSlugs.filter((s) => s !== slug);
      if (d.oldSlugs.length !== before) changed = true;
    }
  });

  return changed;
}

module.exports = { slugify, syncDessertSlugs };
