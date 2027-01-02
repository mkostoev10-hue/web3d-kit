# Web3D Kit

**Создайте интерактивную страницу товара из моделей Blender.** Расставьте предметы, подберите материалы и задайте движение камеры в браузере. Скачайте готовый сайт на Three.js для своего хостинга. Файлы остаются на вашем устройстве.

**[Открыть демо](https://mkostoev10-hue.github.io/web3d-kit/)** · **[Открыть Studio](https://mkostoev10-hue.github.io/web3d-kit/studio/)** · **[Руководство](https://mkostoev10-hue.github.io/web3d-kit/learn/)** · **[Использовать шаблон](https://github.com/mkostoev10-hue/web3d-kit/generate)** · [English](README.md)

[![Проигрыватель с двумя колонками и четыре ракурса камеры в Studio](docs/media/studio-2-preview.jpg)](https://mkostoev10-hue.github.io/web3d-kit/studio/?scene=stereo)

[Задачи для новичков](https://github.com/mkostoev10-hue/web3d-kit/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) · [Задать вопрос или показать свою сцену](https://github.com/mkostoev10-hue/web3d-kit/discussions) · [Что нового в 2.0](https://github.com/mkostoev10-hue/web3d-kit/releases/tag/v2.0.0)

**Попробуйте Studio 2.0.** В [комнате с проигрывателем](https://mkostoev10-hue.github.io/web3d-kit/studio/?scene=stereo) выберите **Objects → Whole model → Model 2** и поверните левую колонку. Нажмите **Camera tour → Play tour**, чтобы увидеть сцену с четырёх ракурсов.

**Как показать результат заказчику.** Нажмите **Offline preview → Save HTML**. Откройте скачанный файл прямо в современном браузере с WebGL 2. Даже без интернета можно вращать модель и менять цвет [Flux Coupé](https://mkostoev10-hue.github.io/web3d-kit/studio/?scene=lacquer). Для размещения сайта выберите **Download site**, а для продолжения работы — **Save project**.

**Другие примеры.** В меню **Scenes** откройте [Forma Collection](https://mkostoev10-hue.github.io/web3d-kit/studio/?scene=forma), чтобы расположить часы рядом с телефоном, или [Flux Coupé](https://mkostoev10-hue.github.io/web3d-kit/studio/?scene=lacquer), чтобы подобрать цвет кузова и дисков. В руководстве показано, как [собрать сцену](docs/studio.ru.md#как-собрать-сцену), [сохранить черновик](docs/studio.ru.md#как-сохранить-и-открыть-проект) и скачать сайт.

**Переход с 1.7.** Studio открывает старые проекты. Сохраняйте их копии отдельно. Файлы с несколькими моделями или новыми настройками требуют версии 2.0.

**Метки.** Выберите **Woofer** на [колонке Cove](https://mkostoev10-hue.github.io/web3d-kit/studio/?model=speaker) и измените описание динамика.

**Анимация GLB.** В [демо Rotor](https://mkostoev10-hue.github.io/web3d-kit/example/?animated=1) нажмите **Play**, переключитесь с **Orbit** на **Pulse** и [настройте скорость в Studio](https://mkostoev10-hue.github.io/web3d-kit/studio/?model=rotor).

## Первый экспорт

1. Откройте [механические часы](https://mkostoev10-hue.github.io/web3d-kit/gallery/?model=watch) и нажмите **Edit in Studio**. Чтобы загрузить свою модель, выберите **Import GLB** в Studio.
2. Поверните часы, настройте яркость света (**Intensity**) и проверьте, как выглядит сцена на узком экране (**Mobile preview**).
3. Нажмите **Download site**. Распакуйте `Web3D-site.zip` и [откройте сайт через HTTP-сервер](docs/studio.ru.md#как-открыть-готовую-страницу).

В ZIP входит просмотрщик. В автономной HTML-странице, архиве и [файле проекта](docs/studio.ru.md#как-сохранить-и-открыть-проект) могут быть доступны модели, их метаданные, изображения, заголовки и подписи. Перед отправкой проверьте, нет ли в них личных данных.

## Восемь интерактивных примеров

Выберите сцену в [галерее](https://mkostoev10-hue.github.io/web3d-kit/gallery/). Нажмите **Edit in Studio**, чтобы открыть исходную версию сцены и настроить её перед экспортом.

<p>
  <a href="https://mkostoev10-hue.github.io/web3d-kit/gallery/?model=turntable"><img src="models/templates/turntable.webp" width="48%" alt="Разобрать проигрыватель Tempo"></a>
  <a href="https://mkostoev10-hue.github.io/web3d-kit/gallery/?model=speaker"><img src="models/templates/speaker.webp" width="48%" alt="Изменить отделку колонки Cove"></a>
</p>
<p>
  <a href="https://mkostoev10-hue.github.io/web3d-kit/gallery/?model=watch"><img src="models/templates/watch.webp" width="32%" alt="Разобрать часы Meridian по слоям"></a>
  <a href="https://mkostoev10-hue.github.io/web3d-kit/gallery/?model=car"><img src="models/templates/car.webp" width="32%" alt="Изменить цвет купе Flux"></a>
  <a href="https://mkostoev10-hue.github.io/web3d-kit/gallery/?model=house"><img src="models/templates/house.webp" width="32%" alt="Осмотреть дом Terrace"></a>
</p>
<p>
  <a href="https://mkostoev10-hue.github.io/web3d-kit/gallery/?model=sneaker"><img src="models/templates/sneaker.webp" width="32%" alt="Сравнить материалы кроссовка Ridge"></a>
  <a href="https://mkostoev10-hue.github.io/web3d-kit/gallery/?model=headphones"><img src="models/templates/headphones.webp" width="32%" alt="Повернуть наушники Phase"></a>
  <a href="https://mkostoev10-hue.github.io/web3d-kit/gallery/?model=phone"><img src="models/templates/phone.webp" width="32%" alt="Рассмотреть камеры телефона Axis"></a>
</p>

[Руководство по галерее](docs/gallery.md) · [Инструкция по Studio](docs/studio.ru.md) · [На компьютере](docs/media/studio.webp) · [На телефоне](docs/media/studio-mobile.webp)

## Быстрый запуск

Установите [Node.js](https://nodejs.org/) версии 22 или новее вместе с npm. Если исходники уже скачаны, откройте их папку в терминале и начните с `npm ci`.

```sh
git clone https://github.com/mkostoev10-hue/web3d-kit.git
cd web3d-kit
npm ci
npm run dev
```

Откройте [Kino 35](http://127.0.0.1:4173/web3d-starter/), [Studio](http://127.0.0.1:4173/web3d-starter/studio/) или [минимальный пример](http://127.0.0.1:4173/web3d-starter/example/index.html). Сервер доступен только на этом компьютере. После правок выполните `npm run build` во втором терминале и обновите вкладку. Автоматической пересборки нет.

## Инструменты разработки

Первая команда создаст проект в новой папке. Для запуска откройте её и выполните `npm ci` и `npm run dev`. Остальные две команды запускаются из исходной папки набора.

```sh
node packages/create-web3d-kit/cli.mjs ../my-scene
npm run glb -- inspect models/kino.glb
npm run glb -- optimize models/kino.glb models/kino-small.glb
```

[Генератор](packages/create-web3d-kit/README.md) работает локально, без публикации в npm. [Оптимизатор](docs/optimization.md) записывает отдельную копию GLB. Откройте её в Studio и сравните с оригиналом.

- [Руководство для Vue 3 и Vite](integrations/vue/README.md) показывает, как разместить просмотрщик в корне сайта или в подпапке.
- [Дополнение Blender](integrations/blender/README.md) экспортирует выбранные объекты в текущем кадре.
- [Компонент React с типами TypeScript](integrations/react/README.md) встраивает готовый просмотрщик через iframe.
- [Пример Next.js](integrations/next/README.md) поддерживает демонстрационную камеру и ваш экспорт из Studio.

## Что попробовать

- **Поверните камеру.** Перетаскивайте модель мышью или проведите пальцем по горизонтали. Для клавиатуры выберите модель клавишей Tab, затем используйте стрелки и Home.
- **Измените отделку.** Сравните серебристый, графитовый и оранжевый корпус. При повороте заметно, как студийный свет отражается в металле и стекле.
- **Рассмотрите объектив.** Прокрутка раздвигает три секции вдоль оптической оси. При включённом уменьшении движения виды переключаются сразу. Без WebGL 2 доступны снимок и текст.

[Мобильный экран](docs/media/mobile.webp) · [Разборка объектива](docs/media/assembly.webp) · [Камера в движении](docs/media/tour.gif)

## С чего начать свой сайт

Редактор Studio и экспортированный сайт используют Three.js и обычный JavaScript. В демо с камерой GSAP управляет разборкой объектива при прокрутке.

[Пример с GLB](https://mkostoev10-hue.github.io/web3d-kit/example/) · [Примеры кода](docs/recipes.md) · [Руководство разработчика](docs/guide.md)

| Задача                                             | Где смотреть                                                    |
| -------------------------------------------------- | --------------------------------------------------------------- |
| Показать модель из Blender с управлением ползунком | [Минимальный просмотрщик](example/viewer.js)                    |
| Сделать конфигуратор материалов                    | [Выбор цвета](index.html) и [настройки PBR](studio.js)          |
| Показать устройство продукта                       | [Траектория камеры](studio.js) и [привязка к прокрутке](app.js) |
| Изменить геометрию Kino 35                         | [Генератор](scripts/model.mjs) и [руководство](docs/guide.md)   |

По умолчанию минимальный просмотрщик показывает [куб из Blender](fixtures/cube.glb). Добавьте к адресу `?animated=1`, чтобы загрузить [скульптуру Rotor](fixtures/rotor.glb). Её создаёт [скрипт rotor.mjs](scripts/rotor.mjs).

В `models/` лежат авторская модель камеры и резервное изображение. В [assets.json](assets.json) собраны ссылки на дополнительные ресурсы CC0. Демо загружает модели и библиотеки локально и использует системные шрифты.

## Сборка и тесты

```sh
npm run build
npm run preview
```

В `dist/` попадают только перечисленные в сборщике файлы и нужные модули npm. Сайт работает в подкаталоге. Перед публикацией прочтите [инструкции для GitHub Pages](docs/release.md).

Для каждой версии Playwright один раз установите браузеры. На Windows выполните следующие команды.

```sh
npx playwright install --no-shell chromium firefox webkit
npm run check
```

На Ubuntu используйте среду, где разрешена установка системных пакетов браузеров.

```sh
npx playwright install --with-deps --no-shell chromium firefox webkit
CI=true LIBGL_ALWAYS_SOFTWARE=1 xvfb-run -a npm run check
```

`npm run check` запускает Biome, сборку, тесты канонических адресов и Playwright на отдельном порту. Для самостоятельного запуска `npm test` нужна готовая сборка. Проверяются пиксели WebGL, просмотрщик, клавиатура, ошибки браузера, сенсорное управление в эмуляции и режим без WebGL.

## Проект

[![Проверки на Windows и Ubuntu](https://github.com/mkostoev10-hue/web3d-kit/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/mkostoev10-hue/web3d-kit/actions/workflows/checks.yml)
[![Код под MIT](https://img.shields.io/badge/code-MIT-242424)](LICENSE)
[![Node.js от 22](https://img.shields.io/badge/Node.js-22%2B-35774a)](package.json)
[![Тесты Playwright](https://img.shields.io/badge/tests-Playwright-385997)](playwright.config.js)

[Как внести вклад](CONTRIBUTING.md) · [Разработчики](CONTRIBUTORS.md) · [Релизы](https://github.com/mkostoev10-hue/web3d-kit/releases)

[Изменения](CHANGELOG.md) · [Планы](ROADMAP.md) · [Безопасность](SECURITY.md) · [Правила общения](CODE_OF_CONDUCT.md)

На собственный код, модель камеры и снимки распространяется [MIT](LICENSE). Three.js использует MIT. Для GSAP действуют [отдельные условия](THIRD_PARTY.md), особенно важные для разработчиков визуальных конструкторов анимаций.
