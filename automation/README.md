# Automation — Wallet & Callback MVP

Mock SUT (контракт из `../TEST-PLAN.MD §1.3`) + автотесты critical path на
Playwright/TypeScript. Реального API не было — мок нужен, чтобы коллекцию и
тесты можно было реально запустить, а не просто прочитать.

## Запуск

```bash
cd automation
npm install
npm test          # поднимает мок, гоняет 6 тестов, гасит мок
```

Поднять мок отдельно (для ручных проверок / Postman):

```bash
npm start          # http://localhost:3000
```

## Что покрыто автотестами

| Тест | Риск | Кейс | Что проверяет |
| --- | --- | --- | --- |
| `psp-deposit.spec.ts` › successful signed deposit | — | TC-07 | Базовый happy path |
| `psp-deposit.spec.ts` › replay same idempotencyKey | R1 | TC-17 | Повтор коллбэка не кредитует дважды |
| `psp-deposit.spec.ts` › parallel duplicates (BUG-001) | R1 | TC-18 | То же самое, но под гонкой |
| `signature-security.spec.ts` › unsigned/forged callback | R3 | TC-15 | Без подписи деньги не двигаются |
| `tenant-isolation.spec.ts` › cross-tenant credit (BUG-002) | R2 | TC-25 | Тенант A не кредитует пользователя тенанта B |
| `gsp-callback.spec.ts` › parallel GSP win callbacks | R5 | TC-19 | Тот же двойной кредит, что в BUG-001, но на GSP |

Выбор — по риск-матрице (`../TEST-PLAN.MD §5.1`): 4 из 5 HIGH-рисков покрыты
автотестом. R4 (границы по сумме) остался только в Postman и вручную — там
нужен набор точек, а не один тест, и это уже не укладывалось в лимит ТЗ.

Тест на гонку (BUG-001) — проверенный: временно ломал `withIdempotency`
(возвращал зазор между проверкой ключа и записью), тест падал, `applied`
приходило дважды. Значит ловит реальную гонку, а не проходит просто так.

## Структура

```
automation/
  src/            # мок SUT (Node/Express, без сборки)
    app.js        # роуты: auth, wallet, psp/gsp callback
    store.js      # in-memory состояние + мьютекс по ключу
    money.js       # decimal -> minor units, границы суммы
    signature.js    # HMAC подпись/проверка
    tenants.js      # секреты тенантов — общий источник для сервера и тестов
    start.js         # standalone-запуск (npm start)
  tests/
    fixtures/
      apiClient.ts   # обёртка над HTTP — аналог page object для API
      signature.ts    # HMAC на стороне клиента
      tenants.ts       # секреты тенантов (импорт из src/tenants.js)
      testData.ts       # уникальные email/idempotencyKey, подсчёт applied/duplicate
    *.spec.ts           # тесты, см. таблицу выше
  playwright.config.ts  # webServer сам стартует/гасит мок
```

## Осознанные упрощения мока

- Подпись коллбэка проверяется по `tenantId` из тела — без секрета тенанта
  подпись в принципе не может быть валидной, поэтому неизвестный `tenantId`
  тоже даёт `401`, а не `404`.
- Курс валют не поддержан: валюта коллбэка должна совпадать с валютой счёта
  (`EUR`), иначе `422` — как в BUG-003.
- `MAX_AMOUNT = 1 000 000.00` — зафиксировано как константа (`src/store.js`),
  в исходном контракте эта граница не была числом.
- Идемпотентность — только «точный повтор ⇒ duplicate=true», без отдельной
  проверки на подмену суммы под тем же ключом. Такую проверку не подтверждает
  ни один тест, поэтому её здесь нет.
- GSP bet/win не отслеживают состояние раунда (win без ставки, повторное
  урегулирование) — это вне объёма MVP, отмечено в риск-матрице (R8) как
  сознательно не покрытое, а не забытое.

## Прогон API-коллекции (Postman/newman)

```bash
npm start   # в одном терминале
cd ../api-collection
npx newman run igaming-wallet.postman_collection.json -e igaming-wallet.postman_environment.json
```
