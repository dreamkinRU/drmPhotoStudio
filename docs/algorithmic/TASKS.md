# Первая серия · ALG-001…016

Статус работы хранится в Issue и отчёте соответствующего PR. Номера в последнем столбце относятся к ALG. Зависимости нужны к моменту приёмки. Один PR объединяет три связанные задачи одного исполнителя первой серии.

| Задача | Роль | Ожидаемый результат | Зависит от |
|---|---|---|---|
| [ALG-001](https://github.com/dreamkinRU/drmPhotoStudio/issues/18) | MANAGER | Закрепить базу PR #17 | — |
| [ALG-002](https://github.com/dreamkinRU/drmPhotoStudio/issues/19) | MANAGER | Зафиксировать требования и G0–G14 | 001 |
| [ALG-003](https://github.com/dreamkinRU/drmPhotoStudio/issues/20) | MANAGER | Настроить координацию пяти ролей | 001 |
| [ALG-004](https://github.com/dreamkinRU/drmPhotoStudio/issues/21) | MANAGER | Определить границы модулей и проверки | 002,003 |
| [ALG-005](https://github.com/dreamkinRU/drmPhotoStudio/issues/22) | W-01 | Разобрать сегментацию текущего движка | 001 |
| [ALG-006](https://github.com/dreamkinRU/drmPhotoStudio/issues/23) | W-01 | Подготовить метрики промежуточных масок | 005 |
| [ALG-007](https://github.com/dreamkinRU/drmPhotoStudio/issues/24) | W-01 | Измерить утечки фона | 005 |
| [ALG-008](https://github.com/dreamkinRU/drmPhotoStudio/issues/25) | W-02 | Уточнить зоны макушки, лица и одежды | 001 |
| [ALG-009](https://github.com/dreamkinRU/drmPhotoStudio/issues/26) | W-02 | Найти этап потери макушки | 008 |
| [ALG-010](https://github.com/dreamkinRU/drmPhotoStudio/issues/27) | W-02 | Протестировать анатомические зоны | 008 |
| [ALG-011](https://github.com/dreamkinRU/drmPhotoStudio/issues/28) | W-03 | Проверить вклад восстановления волос | 001 |
| [ALG-012](https://github.com/dreamkinRU/drmPhotoStudio/issues/29) | W-03 | Сгенерировать эталонные пряди | 011 |
| [ALG-013](https://github.com/dreamkinRU/drmPhotoStudio/issues/30) | W-03 | Измерить исходное качество Alpha | 012 |
| [ALG-014](https://github.com/dreamkinRU/drmPhotoStudio/issues/31) | W-04 | Собрать один HTML из модулей | 004 |
| [ALG-015](https://github.com/dreamkinRU/drmPhotoStudio/issues/32) | W-04 | Описать бюджет памяти и проверки | 004 |
| [ALG-016](https://github.com/dreamkinRU/drmPhotoStudio/issues/33) | W-04 | Подготовить выбор разрешения | 015 |

## Вторая серия · ALG-017…021

| Задача | Роль | Ожидаемый результат | Зависит от |
|---|---|---|---|
| [ALG-017](https://github.com/dreamkinRU/drmPhotoStudio/issues/39) | W-04 | G3: выбор рабочей сетки 0,5/1/2/4/8 МП и расчёт памяти | ALG-014…016, PR #38 |
| [ALG-018](https://github.com/dreamkinRU/drmPhotoStudio/issues/40) | W-02 | G4-A: изолированный эксперимент с потерей макушки | ALG-008…010, PR #38 |
| [ALG-019](https://github.com/dreamkinRU/drmPhotoStudio/issues/41) | W-01 | G4-B: эксперимент с утечкой фона над плечом | ALG-005…007, PR #38 |
| [ALG-020](https://github.com/dreamkinRU/drmPhotoStudio/issues/42) | W-03 | G8: тёмные и светлые линии, ложные линии и потери | ALG-011…013, PR #38 |
| [ALG-021](https://github.com/dreamkinRU/drmPhotoStudio/issues/44) | W-01 | Локализация глобального diff после PR #43 | ALG-019, PR #43 |

[Открытые задания](https://github.com/dreamkinRU/drmPhotoStudio/issues?q=is%3Aissue+is%3Aopen+ALG+in%3Atitle) · [Проверки](https://github.com/dreamkinRU/drmPhotoStudio/actions/workflows/offline-v2.yml) · [Передача работы](HANDOFF.md)
