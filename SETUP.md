# Read&Knead — как запустить

Приложение — обычные статичные файлы, без сборки и без сервера. Хостинг — бесплатный Cloudflare Pages.

## 1. GitHub

1. Создай репозиторий `read-and-knead` (можно приватный).
2. Загрузи в него **всё содержимое** этой папки: `index.html`, `styles.css`, `js/`, иконки, `_headers`, `privacy.html` и т. д. Проще всего через сайт: **Add file → Upload files**, перетащить файлы и папку `js`, нажать **Commit changes**.

## 2. Cloudflare Pages

1. dash.cloudflare.com → **Workers & Pages → Create → Pages → Connect to Git**.
2. Выбери репозиторий `read-and-knead`.
3. Настройки сборки:
   - Framework preset: **None**
   - Build command: **оставить пустым**
   - Build output directory: **/**
4. **Save and Deploy**. Через минуту сайт будет на адресе вида `https://read-and-knead.pages.dev`.

Каждый новый коммит в GitHub будет выкладываться автоматически.

После этого приложение уже работает: каждый пользователь при первом входе подключает свой бесплатный ключ Gemini, данные хранятся на его устройстве.

## 3. Вход через Google (синхронизация телефона и iPad)

Без этого шага кнопки входа просто не видно. Всё бесплатно.

1. Открой console.cloud.google.com, создай проект **Read&Knead**.
2. **APIs & Services → Library** → найди **Google Drive API** → **Enable**.
3. **Google Auth Platform → Branding** (или «OAuth consent screen»):
   - App name: Read&Knead, support email — твоя почта
   - Audience: **External**
   - App home page: `https://read-and-knead.pages.dev`
   - Privacy policy: `https://read-and-knead.pages.dev/privacy.html`
   - Authorized domain: `read-and-knead.pages.dev`
4. **Data access → Add or remove scopes** → добавь `https://www.googleapis.com/auth/drive.appdata` (он в разделе неконфиденциальных).
5. **Clients → Create client → Web application**:
   - Authorized JavaScript origins: `https://read-and-knead.pages.dev` (и свой домен, если подключишь)
   - Redirect URIs не нужны.
   - Скопируй **Client ID** (заканчивается на `.apps.googleusercontent.com`).
6. Вставь Client ID в файл `js/config.js` вместо пустых кавычек и закоммить.
7. Пока приложение в режиме **Testing**, войти могут только почты из списка **Audience → Test users** — добавь туда свою.
8. Чтобы открыть вход для всех: **Audience → Publish app**. Для разрешения drive.appdata нужна только базовая проверка (название, логотип, ссылки на сайт и политику). Google может попросить подтвердить владение доменом — это делается через Google Search Console.

## 4. Постоянный вход (всё само уходит в Google Drive)

Без этого шага вход действует около часа и его надо повторять кнопкой.

1. console.cloud.google.com → проект Read&Knead → **Google Auth Platform → Clients** → открой свой Web client.
2. **Authorized redirect URIs → Add URI**: `https://read-and-knead.pages.dev/api/google/callback` → **Save**.
3. Там же **Client secrets → Add secret**, скопируй секрет. Никому его не отправляй и не клади в репозиторий.
4. dash.cloudflare.com → **Workers & Pages → read-and-knead → Settings → Variables and Secrets → Add**: тип **Secret**, имя `GOOGLE_CLIENT_SECRET`, значение — секрет. **Save**.
5. **Deployments** → у последней сборки **⋯ → Retry deployment**: секрет начинает действовать с новой сборки.
6. **Google Auth Platform → Audience → Publish app**. В режиме Testing Google сбрасывает вход каждые 7 дней.

Код — `functions/api/google/[action].js`. Он ничего не хранит: долгий ключ Google лежит зашифрованным в cookie в браузере самого пользователя.

## 5. Kindle (облегчённая версия)

Адрес: `https://read-and-knead.pages.dev/kindle/`. С обычного адреса Kindle попадает туда сам. Код лежит в папке `kindle/` и написан на старом JavaScript (ES5): современный браузер Kindle не запускает.

Если Google не пускает войти прямо с Kindle, включи вход по коду с телефона:

1. console.cloud.google.com → проект Read&Knead → **Google Auth Platform → Clients → Create client** → тип **TVs and Limited Input devices**, имя `Read&Knead Kindle`. Проект должен быть тот же самый, иначе Kindle не увидит книги.
2. dash.cloudflare.com → **Workers & Pages → read-and-knead → Settings → Variables and Secrets → Add**, два значения типа **Secret**: `GOOGLE_TV_CLIENT_ID` и `GOOGLE_TV_CLIENT_SECRET`.
3. **Deployments** → у последней сборки **⋯ → Retry deployment**. На экране входа появится кнопка «Войти по коду с телефона».

## Что где хранится

- Книги, текст страниц, коробка слов — IndexedDB в браузере пользователя.
- Ключ Gemini — localStorage браузера пользователя.
- При входе через Google — файл `readknead-data.json` в скрытой папке приложения в Google Drive пользователя.
- Фото страниц — IndexedDB в браузере, а при входе через Google ещё и отдельные файлы в той же скрытой папке Google Drive. В обычном списке файлов Диска её не видно.
