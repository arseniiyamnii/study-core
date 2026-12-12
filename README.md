# study-core

Ядро учебных PWA: движок тренажёра и модули упражнений. Курс (например, `greek-trainer`) хранит только контент, правила языка и тексты. Ядро подключается с того же origin по пути `../study-core/core/<major>/`.

## Структура

```
core/<major>/            движок: boot.js, app.js, i18n, anki, таблички, уведомления
core/<major>/version.js  версия ядра
core/<major>/files.json  список файлов для офлайн-кэша курса, генерирует tools/files.mjs
modules/<name>/<major>/index.js   модуль упражнения
tools/                   проверка версий и pre-commit хук
```

Несовместимая версия ядра или модуля живёт в новом каталоге `<major>`. Старый каталог остаётся, поэтому курсы, привязанные к старой мажорной версии, продолжают работать.

## Версии

Всё версионируется по semver, начиная с 1.0.0:

- major — несовместимое изменение: другой формат данных, ключей прогресса, контракта модуля или API языка;
- minor — совместимая новая возможность;
- patch — исправление ошибки.

Перед коммитом `tools/check.mjs --staged` проверяет, что у каждого изменённого модуля и ядра поднята `version`, а её major совпадает с каталогом. Установка хука:

```
cp tools/pre-commit .git/hooks/pre-commit
```

## Подключение курса

`index.html` курса:

```html
<link rel="stylesheet" href="../study-core/core/1/style.css">
<script type="module">
const { boot } = await import('../study-core/core/1/boot.js');
await boot('course.json');
</script>
```

`boot` читает `course.json` и загружает языковой модуль, строки и данные. Затем импортирует модули упражнений и проверяет диапазоны версий. Несовпадения попадают в `course.problems`.

## Формат course.json

| Поле | Значение |
|---|---|
| `id` | Идентификатор курса. Используется в файле экспорта, не меняется после релиза |
| `version` | Версия курса, semver |
| `name` | Название в шапке и в хабе |
| `core` | Диапазон версий ядра, например `^1.0.0` |
| `lang`, `langApi` | Путь к языковому модулю и требуемый диапазон его API |
| `uiLang` | Язык интерфейса: `ru`, `en` |
| `strings` | JSON с переопределениями строк интерфейса |
| `data` | Словарь `имя → путь к JSON`. Модули получают его как `ctx.data` |
| `packs` | `cheer` и `notify`: собственные таблички и уведомления курса |
| `deck` | Встроенная Anki-колода: `url`, `name` |
| `help`, `release`, `feedback` | Справка, `app-release.json` для APK, ссылка на issues |
| `exercises` | Список упражнений, см. ниже |

Колода для `deck` — обычный `.apkg`. Колоду курса greek-trainer собирает генератор `phrasebook/` из приватного репозитория https://github.com/arseniiyamnii/anki-generators, там же описано, как её обновить.

Упражнение:

```json
{ "id": "time", "module": "time@^1.0.0", "group": "Время", "title": "Время", "sub": "и τέταρτο, παρά, μισή", "weight": 5 }
```

`id` — ключ прогресса в `localStorage` (`gt.items`, `gt.stats`, `gt.opts`). После релиза его не менять. `weight` задаёт вклад упражнения в общий процент «Язык пройден». Остальные поля передаются модулю как `ctx.ex`.

## Контракт модуля

```js
export const version = '1.0.0';
export const strings = { ru: { key: 'текст {var}' }, en: { key: 'text {var}' } };
export function create(ctx) { return { kind: 'choice', gen(o, key) { … }, … }; }
```

`ctx`:

| Поле | Значение |
|---|---|
| `ex` | Запись упражнения из `course.json` |
| `data` | Загруженные JSON из `course.data` |
| `lang` | Языковой модуль курса |
| `util` | Общие функции ядра: `pick`, `shuffle`, `esc`, `sayAttr`, парсеры цен, времени, дат |
| `T(key, vars)` | Строка модуля: сначала `strings.json` курса (`<module>.<key>`), затем `strings` модуля |
| `t(key, vars)` | Строка ядра |
| `X` | Тексты упражнения из `data.texts[ex.id]` и `ex.texts`: шпаргалки и прочий контент курса |
| `rt` | `rt.mode(id)`, `rt.optsFor(mode)`. Доступны после старта приложения |

Объект упражнения повторяет формат режимов прежнего `app.js`: `kind` (`choice`, `input`, `card`, `type`, `speak`), `options`, `gen`, `units`, `size`, `record`, `freshScore`, `ref`, `cheat`, `goals`. Дополнительно:

- `needs: 'recognize'` — упражнение показывается, только если устройство распознаёт речь;
- `legacyKey(scopeId, key)` — переводит старые ключи прогресса в новые единицы;
- `sayExOpt: true` — показывает настройку «озвучивать пример».

Общий код нескольких модулей лежит в модулях-библиотеках: `alphabet-lib`, `num-lib`, `vocab-lib`. Их импортируют по относительному пути с мажорной версией.

## API языкового модуля

Модуль курса (`lang.js`) экспортирует `api` — версию контракта, сейчас `1.0.0`. Остальные экспорты:

| Экспорт | Кто использует |
|---|---|
| `code`, `locale`, `speech`, `voice` | Ядро: язык озвучки, фильтр голосов, распознавание речи |
| `norm(s)`, `exact(s)` | Ядро: проверка ввода без учёта и с учётом диакритики |
| `numNorm`, `numExact` | Ядро: ввод чисел словами |
| `sayNorm(s)` | Ядро: сравнение распознанной речи |
| `wrongLayout(s)` | Ядро: подсказка «включи раскладку» |
| `num(n, gender)`, `numForms(n)`, `numRows(n, shown)` | `numbers` |
| `price(e, c, style)` | `prices` |
| `phone(digits)` | `phone` |
| `timeSpoken`, `timeDigital`, `timeParts`, `timeGloss`, `SPOKEN_UNITS`, `DIGITAL_UNITS` | `time` |
| `date`, `dayUnits`, `DATE_UNITS`, `MONTHS`, `MONTHS_GEN`, `MONTHS_RU`, `MONTHS_RU_GEN` | `dates` |
| `DAYS`, `DAYS_RU` | `calendar` |
| `lc`, `cap`, `capLike`, `phon`, `typeNorm`, `unaccentUpper`, `unaccentLower` | модули слов, таблиц и алфавита |

Если курсу не нужно упражнение, функции для него можно не реализовывать.

## Строки интерфейса

Ядро берёт строку в таком порядке: `strings.json` курса, словарь `uiLang` ядра, русский словарь ядра. Курс может переопределить любую строку ядра или модуля по ключу. Ключи модулей имеют префикс имени модуля: `letters.whomTrap`.
