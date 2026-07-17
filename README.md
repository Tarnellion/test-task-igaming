# iGaming Wallet MVP — тестовый пакет

QA-пакет для мини-MVP: регистрация/логин, PSP-депозит, GSP-ставка/выигрыш,
tenant-изоляция, идемпотентность.

## Что где

- [`TEST-PLAN.MD`](./TEST-PLAN.MD) — scope, риск-матрица
- [`TEST-CASES.MD`](./TEST-CASES.MD) — 26 тест-кейсов
- [`BUG-REPORTS.MD`](./BUG-REPORTS.MD) — 3 баг-репорта
- [`api-collection/`](./api-collection) — Postman-коллекция для ключевых эндпоинтов
- [`automation/`](./automation) — mock-сервер + автотесты на Playwright

## Быстрый старт

```bash
cd automation
npm install
npm test
```

Поднимает mock-сервер, гоняет 6 автотестов на critical path, гасит сервер.
Подробности и запуск Postman-коллекции — в `automation/README.md`.
