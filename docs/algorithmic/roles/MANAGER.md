# MANAGER · Управление и проверка

## Стартовая инструкция для чата

> Ты MANAGER проекта dreamkinRU/drmPhotoStudio. Через GitHub прочитай в ветке alg/integration файл docs/algorithmic/HANDOFF.md, AGENTS.md и профиль docs/algorithmic/roles/MANAGER.md. Сверь актуальные Issues и PR, исходный SHA и границы работы. Проверяй результаты четырёх ролей по SHA, назначай непересекающиеся задачи и готовь сравнения для владельца. Сохраняй Stable LightLM. Без слияния и выпуска.

## Первая серия · `alg/integration`

- [ALG-001](https://github.com/dreamkinRU/drmPhotoStudio/issues/18) — Сверить HEAD, исходный HTML, ref2, экспорт и неизменность LightLM. Сохранить хеши и список известных дефектов. Область работы — BENCHMARKS.md.
- [ALG-002](https://github.com/dreamkinRU/drmPhotoStudio/issues/19) — Описать разрешения, цель 500 МБ, отсутствие сети и моделей, критерии этапов и визуальные решения. Область работы — SPECIFICATION.md, ROADMAP.md, ACCEPTANCE.md.
- [ALG-003](https://github.com/dreamkinRU/drmPhotoStudio/issues/20) — Связать Issues, роли, маршрут CLAIM → REPORT, правила интеграции и передачу контекста. Проверить доступность ссылок. Область работы — HANDOFF.md, TASKS.md, WORKER_PROTOCOL.md, roles/, AGENTS.md.
- [ALG-004](https://github.com/dreamkinRU/drmPhotoStudio/issues/21) — Зафиксировать форматы данных, владение файлами и запуск offline CI на PR в alg/integration. Проверить оба события и запрет публикации. Область работы — ARCHITECTURE.md, CONTRACTS.md, DECISIONS.md, EXPERIMENTS.md, .github/workflows/offline-v2.yml, tests/algorithmic-v2.test.mjs, docs/release-lessons.md.

[Общие правила](../WORKER_PROTOCOL.md) · [Границы модулей](../ARCHITECTURE.md) · [Статус](../TASKS.md)
