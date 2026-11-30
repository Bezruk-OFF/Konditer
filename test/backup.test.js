"use strict";

/**
 * Unit-тесты для сверки записей вручную удалённых бэкапов (пункт 1 PLAN.md).
 * Запуск: npm test  (или node --test test/)
 */

const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
    listBackups,
    reconcileBackupRecords,
    isSafeBackupName,
} = require("../utils/backup");

let tmpDir;

beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "konditer-backup-test-"));
});

afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
});

/** Создаёт ZIP-файл с заданным временем модификации. */
function makeZip(name, mtimeMs) {
    const full = path.join(tmpDir, name);
    fs.writeFileSync(full, "PK\u0003\u0004 fake zip content");
    if (mtimeMs !== undefined) {
        fs.utimesSync(full, new Date(mtimeMs), new Date(mtimeMs));
    }
    return full;
}

// ============ listBackups ============

test("listBackups: возвращает [] для несуществующей папки", () => {
    const missing = path.join(tmpDir, "no-such-dir");
    assert.deepEqual(listBackups(missing), []);
});

test("listBackups: пустая папка даёт пустой список", () => {
    assert.deepEqual(listBackups(tmpDir), []);
});

test("listBackups: учитывает только .zip и сортирует от новых к старым", () => {
    const now = Date.now();
    makeZip("backup-2026-11-01-111.zip", now - 3000);
    makeZip("backup-2026-11-03-333.zip", now - 1000);
    makeZip("backup-2026-11-02-222.zip", now - 2000);
    fs.writeFileSync(path.join(tmpDir, "readme.txt"), "не архив");
    fs.mkdirSync(path.join(tmpDir, "subdir.zip")); // каталог с .zip в имени

    const list = listBackups(tmpDir);

    assert.deepEqual(
        list.map((b) => b.name),
        ["backup-2026-11-03-333.zip", "backup-2026-11-02-222.zip", "backup-2026-11-01-111.zip"],
    );
    for (const b of list) {
        assert.equal(typeof b.size, "number");
        assert.ok(b.size > 0);
        assert.ok(!Number.isNaN(Date.parse(b.date)), "date в формате ISO");
    }
});

test("listBackups: файл, удалённый вручную между readdir и stat, не роняет список", () => {
    makeZip("backup-2026-11-01-111.zip", Date.now() - 1000);
    const doomed = makeZip("backup-2026-11-02-222.zip", Date.now());

    // Эмулируем гонку: fs.statSync для doomed будет бросать ENOENT.
    const originalStatSync = fs.statSync;
    fs.statSync = (p, ...args) => {
        if (String(p).endsWith("backup-2026-11-02-222.zip")) {
            const err = new Error("ENOENT");
            err.code = "ENOENT";
            throw err;
        }
        return originalStatSync(p, ...args);
    };
    try {
        const list = listBackups(tmpDir);
        assert.deepEqual(
            list.map((b) => b.name),
            ["backup-2026-11-01-111.zip"],
        );
    } finally {
        fs.statSync = originalStatSync;
    }
    assert.ok(fs.existsSync(doomed) === false || fs.existsSync(doomed) === true);
});

// ============ reconcileBackupRecords ============

test("reconcileBackupRecords: пустой/отсутствующий список — очистка не требуется, changed=false", () => {
    for (const input of [undefined, null, []]) {
        const res = reconcileBackupRecords(input, tmpDir);
        assert.equal(res.changed, false);
        assert.deepEqual(res.removed, []);
        assert.match(res.message, /очистка не требуется/);
    }
});

test("reconcileBackupRecords: живые записи сохраняются, changed=false", () => {
    makeZip("backup-2026-11-01-111.zip");
    makeZip("backup-2026-11-02-222.zip");
    const records = [
        { name: "backup-2026-11-01-111.zip", size: 10 },
        { filename: "backup-2026-11-02-222.zip", size: 20 },
    ];

    const res = reconcileBackupRecords(records, tmpDir);

    assert.equal(res.changed, false);
    assert.deepEqual(res.kept, records);
    assert.equal(res.removed.length, 0);
    // Файлы на диске не тронуты
    assert.ok(fs.existsSync(path.join(tmpDir, "backup-2026-11-01-111.zip")));
    assert.ok(fs.existsSync(path.join(tmpDir, "backup-2026-11-02-222.zip")));
});

test("reconcileBackupRecords: удаляет только подтверждённые «мёртвые» записи", () => {
    makeZip("backup-2026-11-01-111.zip");
    const live = { name: "backup-2026-11-01-111.zip", size: 10 };
    const dead = { name: "backup-2026-10-01-000.zip", size: 999 };
    const records = [live, dead];

    const res = reconcileBackupRecords(records, tmpDir);

    assert.equal(res.changed, true);
    assert.deepEqual(res.kept, [live]);
    assert.deepEqual(res.removed, [dead]);
    assert.match(res.message, /1/);
    // Живой архив на месте
    assert.ok(fs.existsSync(path.join(tmpDir, "backup-2026-11-01-111.zip")));
});

test("reconcileBackupRecords: при отсутствующей папке бэкапов все именованные записи — мёртвые", () => {
    const missing = path.join(tmpDir, "no-such-dir");
    const res = reconcileBackupRecords(
        [{ name: "backup-2026-11-01-111.zip" }],
        missing,
    );
    assert.equal(res.changed, true);
    assert.deepEqual(res.kept, []);
    assert.equal(res.removed.length, 1);
});

test("reconcileBackupRecords: записи без имени и с нестроковым именем сохраняются", () => {
    const records = [{ size: 1 }, { name: "" }, { name: 42 }, null, {}];
    const res = reconcileBackupRecords(records, tmpDir);
    assert.equal(res.changed, false);
    assert.deepEqual(res.kept, records);
});

test("reconcileBackupRecords: не мутирует исходный массив", () => {
    makeZip("backup-2026-11-01-111.zip");
    const records = [
        { name: "backup-2026-11-01-111.zip" },
        { name: "backup-2026-10-01-000.zip" },
    ];
    const snapshot = JSON.parse(JSON.stringify(records));

    reconcileBackupRecords(records, tmpDir);

    assert.deepEqual(records, snapshot);
    assert.equal(records.length, 2);
});

test("reconcileBackupRecords: имя с путем нормализуется через basename", () => {
    makeZip("backup-2026-11-01-111.zip");
    const res = reconcileBackupRecords(
        [{ name: "backups\\backup-2026-11-01-111.zip" }],
        tmpDir,
    );
    assert.equal(res.changed, false, "файл жив — запись подтверждена");
});

// ============ isSafeBackupName ============

test("isSafeBackupName: принимает корректные имена createBackup()", () => {
    assert.ok(isSafeBackupName("backup-2026-11-29-1764441234567.zip"));
    assert.ok(isSafeBackupName("backup-2026-01-01-1.zip"));
});

test("isSafeBackupName: отвергает пути, traversal и мусор", () => {
    const bad = [
        "../database.json",
        "..\\..\\config.js",
        "/etc/passwd",
        "backups/backup-2026-11-29-1.zip",
        "backup-2026-11-29-1.zip.exe",
        "backup-26-11-29-1.zip",
        "random.zip",
        "",
        null,
        undefined,
        42,
        { name: "backup-2026-11-29-1.zip" },
    ];
    for (const name of bad) {
        assert.equal(isSafeBackupName(name), false, `ожидалось отклонение: ${String(name)}`);
    }
});
