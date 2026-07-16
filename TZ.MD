ТЗ: QA Engineer (Money + Integration Focus)
Контекст
Нужен QA, который умеет проверять не только UI, но и критичные интеграционные потоки:
identity,
PSP/GSP callbacks,
tenant-isolation,
idempotency.
Задание
Подготовить тестовый пакет для мини-MVP потока:
Регистрация/логин.
Deposit callback от PSP.
Bet/win callback от GSP.
Проверки на повторные callback (idempotency).
Что нужно сделать
Test Plan
scope/in-scope/out-of-scope;
риск-матрица (high/medium/low).
Test Cases
минимум 20 кейсов:
functional,
negative,
integration,
tenant leakage.
API checks
Postman/Bruno/HTTP collection для ключевых endpoint.
Проверки кодов, схем, идемпотентности.
Automation (минимум)
3-5 автотестов (любой стек) на critical path.
Bug reports
Смоделировать 3 баг-репорта качественно:
steps,
expected/actual,
severity,
env.
Что сдать
TEST-PLAN.md
TEST-CASES.md (или таблица)
API collection
Папка automation/ с инструкцией запуска
BUG-REPORTS.md
