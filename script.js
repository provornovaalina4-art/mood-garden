
const SUPABASE_URL =
    "https://qbwmxfpkinwvztnpyxrj.supabase.co";

const SUPABASE_KEY =
    "sb_publishable_XQIjvF4RNQSHT4fvI-w5lw_wNhADUnh";

const $ = id => document.getElementById(id);

const moods = {
    joy: {
        name: "Радость",
        light: "#fff3a6",
        dark: "#ffad42"
    },
    calm: {
        name: "Спокойствие",
        light: "#d4fff1",
        dark: "#478ba8"
    },
    inspiration: {
        name: "Вдохновение",
        light: "#f5c2ff",
        dark: "#9561e2"
    },
    sadness: {
        name: "Грусть",
        light: "#b5c7ff",
        dark: "#4655a5"
    },
    anxiety: {
        name: "Тревога",
        light: "#ffc0ad",
        dark: "#c84d70"
    }
};

function startApp() {

    if (!window.supabase) {
        $("auth-status").textContent =
            "Не удалось загрузить библиотеку Supabase.";
        return;
    }

    if (!SUPABASE_KEY.startsWith("sb_publishable_")) {
        $("auth-status").textContent =
            "Добавь публичный ключ Supabase в script.js.";
        return;
    }

    const db = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_KEY
    );

    let user = null;
    let authMode = "login";
    let selectedMood = "calm";
    let selectedDate = dateKey(new Date());
    let currentMonth = new Date();
    let entries = {};
    let recovering = false;
    let loadingId = 0;
    let saving = false;

    const root = document.documentElement;

    function dateKey(date) {
        const year = date.getFullYear();
        const month = String(
            date.getMonth() + 1
        ).padStart(2, "0");

        const day = String(
            date.getDate()
        ).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    function parseDate(value) {
        return new Date(value + "T12:00:00");
    }

    function formatDate(value) {
        return parseDate(value).toLocaleDateString(
            "ru-RU",
            {
                day: "numeric",
                month: "long",
                year: "numeric"
            }
        );
    }

    function redirectURL() {
        if (location.protocol === "file:") {
            return undefined;
        }

        return location.origin + location.pathname;
    }

    function errorMessage(error) {
        const message = error.message || "";

        if (message.includes("Invalid login credentials")) {
            return "Неверная почта или пароль.";
        }

        if (message.includes("Email not confirmed")) {
            return "Сначала подтверди электронную почту.";
        }

        if (message.includes("already registered")) {
            return "Попробуй войти в существующий аккаунт.";
        }

        if (message.includes("rate limit")) {
            return "Превышен лимит запросов. Попробуй позже.";
        }

        if (
            message.includes("not authorized") ||
            message.includes("not allowed")
        ) {
            return "Этот адрес пока недоступен для тестовой регистрации.";
        }

        return message || "Произошла ошибка.";
    }

    function showScreen(screen) {
        $("auth-screen").hidden = screen !== "auth";
        $("app-screen").hidden = screen !== "app";
        $("recovery-screen").hidden =
            screen !== "recovery";

        $("profile-button").hidden =
            screen !== "app";
    }

    $("current-date").textContent =
        new Date().toLocaleDateString("ru-RU", {
            day: "numeric",
            month: "long"
        });

    // РЕГИСТРАЦИЯ И ВХОД

    function setAuthMode(mode) {
        authMode = mode;

        $("login-tab").classList.toggle(
            "active",
            mode === "login"
        );

        $("register-tab").classList.toggle(
            "active",
            mode === "register"
        );

        $("name-field").hidden = mode !== "register";
        $("auth-name").required = mode === "register";

        $("auth-password").autocomplete =
            mode === "register"
                ? "new-password"
                : "current-password";

        $("auth-submit").textContent =
            mode === "login"
                ? "Войти в аккаунт"
                : "Создать аккаунт";

        $("forgot-password").hidden =
            mode === "register";

        $("auth-status").textContent = "";
    }

    $("login-tab").onclick = () =>
        setAuthMode("login");

    $("register-tab").onclick = () =>
        setAuthMode("register");

    $("auth-form").onsubmit = async event => {
        event.preventDefault();

        const email = $("auth-email").value.trim();
        const password = $("auth-password").value;
        const name = $("auth-name").value.trim();
        const mode = authMode;

        $("auth-submit").disabled = true;
        $("auth-status").textContent =
            "Подключаемся...";

        try {
            if (mode === "register") {

                if (!name) {
                    throw new Error("Укажи своё имя.");
                }

                const { data, error } =
                    await db.auth.signUp({
                        email,
                        password,
                        options: {
                            data: {
                                display_name: name
                            },
                            emailRedirectTo: redirectURL()
                        }
                    });

                if (error) throw error;

                if (!data.session) {
                    $("auth-status").textContent =
                        "Проверь почту для подтверждения аккаунта.";
                }

            } else {

                const { error } =
                    await db.auth.signInWithPassword({
                        email,
                        password
                    });

                if (error) throw error;

                $("auth-status").textContent = "";
            }

            $("auth-password").value = "";

        } catch (error) {
            $("auth-status").textContent =
                errorMessage(error);

        } finally {
            $("auth-submit").disabled = false;
        }
    };

    // ВОССТАНОВЛЕНИЕ ПАРОЛЯ

    $("forgot-password").onclick = async () => {
        const email = $("auth-email").value.trim();

        if (!email || !$("auth-email").checkValidity()) {
            $("auth-status").textContent =
                "Сначала введи электронную почту.";
            return;
        }

        if (!redirectURL()) {
            $("auth-status").textContent =
                "Для восстановления пароля открой сайт через локальный сервер или публичную ссылку.";
            return;
        }

        $("forgot-password").disabled = true;

        try {
            const { error } =
                await db.auth.resetPasswordForEmail(
                    email,
                    {
                        redirectTo: redirectURL()
                    }
                );

            if (error) throw error;

            $("auth-status").textContent =
                "Если аккаунт существует, проверь почту.";

        } catch (error) {
            $("auth-status").textContent =
                errorMessage(error);

        } finally {
            $("forgot-password").disabled = false;
        }
    };

    $("recovery-form").onsubmit = async event => {
        event.preventDefault();

        const button =
            event.currentTarget.querySelector("button");

        button.disabled = true;

        try {
            const { error } =
                await db.auth.updateUser({
                    password: $("new-password").value
                });

            if (error) throw error;

            $("new-password").value = "";
            recovering = false;

            showScreen("app");
            await loadEntries();

        } catch (error) {
            $("recovery-status").textContent =
                errorMessage(error);

        } finally {
            button.disabled = false;
        }
    };

    // ВЫБОР НАСТРОЕНИЯ

    function selectMood(mood) {
        if (!moods[mood]) return;

        selectedMood = mood;

        const data = moods[mood];

        root.style.setProperty(
            "--orb-light",
            data.light
        );

        root.style.setProperty(
            "--orb-dark",
            data.dark
        );

        root.style.setProperty(
            "--accent",
            data.light
        );

        $("mood-name").textContent = data.name;

        document.querySelectorAll(".mood")
            .forEach(button => {

                const active =
                    button.dataset.mood === mood;

                button.classList.toggle(
                    "active",
                    active
                );

                button.setAttribute(
                    "aria-pressed",
                    active
                );
            });
    }

    document.querySelectorAll(".mood")
        .forEach(button => {
            button.onclick = () => {
                if (!saving) {
                    selectMood(button.dataset.mood);
                }
            };
        });

    function updateCharacterCount() {
        $("character-count").textContent =
            $("mood-note").value.length + " / 500";
    }

    $("mood-note").oninput = updateCharacterCount;

    // ЗАГРУЗКА ЗАПИСЕЙ ИЗ ОБЛАКА

    async function loadEntries() {
        if (!user) return;

        const requestId = ++loadingId;
        const userId = user.id;

        const start = dateKey(
            new Date(
                currentMonth.getFullYear(),
                currentMonth.getMonth(),
                1
            )
        );

        const end = dateKey(
            new Date(
                currentMonth.getFullYear(),
                currentMonth.getMonth() + 1,
                1
            )
        );

        const { data, error } = await db
            .from("mood_entries")
            .select("*")
            .eq("user_id", userId)
            .gte("entry_date", start)
            .lt("entry_date", end)
            .order("entry_date", {
                ascending: false
            });

        if (
            requestId !== loadingId ||
            user?.id !== userId
        ) {
            return;
        }

        if (error) {
            entries = {};
            renderAll();

            $("save-status").textContent =
                errorMessage(error);

            $("save-mood").disabled = true;
            return;
        }

        entries = {};

        data.forEach(entry => {
            entries[entry.entry_date] = entry;
        });

        updateEditor();
        renderAll();

        $("save-mood").disabled = saving;
    }

    function updateEditor() {
        const entry = entries[selectedDate];

        $("selected-date").value = selectedDate;
        $("selected-date").max = dateKey(new Date());

        $("entry-title").textContent =
            selectedDate === dateKey(new Date())
                ? "Как ты сегодня?"
                : formatDate(selectedDate);

        if (entry) {
            selectMood(entry.mood);
            $("mood-note").value = entry.note || "";

        } else {
            selectMood("calm");
            $("mood-note").value = "";
        }

        $("delete-mood").hidden = !entry;

        updateCharacterCount();
    }

    async function openDate(date, scroll = false) {
        if (
            saving ||
            !date ||
            date > dateKey(new Date())
        ) {
            return;
        }

        selectedDate = date;
        currentMonth = parseDate(date);

        $("save-status").textContent = "";
        $("save-mood").disabled = true;

        await loadEntries();

        if (scroll) {
            window.scrollTo({
                top: 0,
                behavior: "smooth"
            });
        }
    }

    $("selected-date").onchange = event => {
        openDate(event.target.value);
    };

    // СОХРАНЕНИЕ ЗАПИСИ

    function setSaving(value) {
        saving = value;

        [
            "save-mood",
            "delete-mood",
            "prev-month",
            "next-month",
            "selected-date",
            "mood-note",
            "profile-button"
        ].forEach(id => {
            $(id).disabled = value;
        });

        document.querySelectorAll(".mood")
            .forEach(button => {
                button.disabled = value;
            });
    }

    $("save-mood").onclick = async () => {
        if (!user || saving) return;

        if (selectedDate > dateKey(new Date())) {
            return;
        }

        const userId = user.id;

        setSaving(true);

        $("save-status").textContent =
            "Сохраняем...";

        try {
            const { error } = await db
                .from("mood_entries")
                .upsert({
                    user_id: userId,
                    entry_date: selectedDate,
                    mood: selectedMood,
                    note: $("mood-note").value.trim()
                }, {
                    onConflict: "user_id,entry_date"
                });

            if (error) throw error;
            if (user?.id !== userId) return;

            await loadEntries();

            $("save-status").textContent =
                "Твоё настроение сохранено ✨";

        } catch (error) {
            $("save-status").textContent =
                errorMessage(error);

        } finally {
            setSaving(false);
            renderCalendar();
        }
    };

    // УДАЛЕНИЕ ЗАПИСИ

    $("delete-mood").onclick = async () => {
        if (!user || saving) return;

        if (!confirm("Удалить запись за этот день?")) {
            return;
        }

        const userId = user.id;

        setSaving(true);

        try {
            const { error } = await db
                .from("mood_entries")
                .delete()
                .eq("user_id", userId)
                .eq("entry_date", selectedDate);

            if (error) throw error;
            if (user?.id !== userId) return;

            await loadEntries();

            $("save-status").textContent =
                "Запись удалена.";

        } catch (error) {
            $("save-status").textContent =
                errorMessage(error);

        } finally {
            setSaving(false);
            renderCalendar();
        }
    };

    // КАЛЕНДАРЬ

    function renderCalendar() {
        const calendar = $("calendar");

        calendar.replaceChildren();

        const year = currentMonth.getFullYear();
        const month = currentMonth.getMonth();

        const today = dateKey(new Date());

        $("calendar-month").textContent =
            currentMonth.toLocaleDateString(
                "ru-RU",
                {
                    month: "long",
                    year: "numeric"
                }
            );

        const weekdays = [
            "Пн", "Вт", "Ср", "Чт",
            "Пт", "Сб", "Вс"
        ];

        weekdays.forEach(name => {
            const label =
                document.createElement("span");

            label.className = "weekday";
            label.textContent = name;

            calendar.appendChild(label);
        });

        const firstDay =
            (new Date(year, month, 1).getDay() + 6) % 7;

        const daysInMonth =
            new Date(year, month + 1, 0).getDate();

        for (let i = 0; i < firstDay; i++) {
            calendar.appendChild(
                document.createElement("div")
            );
        }

        for (let day = 1; day <= daysInMonth; day++) {

            const key = dateKey(
                new Date(year, month, day)
            );

            const cell =
                document.createElement("button");

            cell.className = "day";
            cell.textContent = day;
            cell.disabled = saving || key > today;

            cell.setAttribute(
                "aria-label",
                formatDate(key)
            );

            if (key === today) {
                cell.classList.add("today");
            }

            if (key === selectedDate) {
                cell.classList.add("selected");
            }

            const entry = entries[key];

            if (entry && moods[entry.mood]) {

                const mood = moods[entry.mood];

                cell.classList.add("filled");

                cell.style.background =
                    `linear-gradient(135deg,
                    ${mood.light}, ${mood.dark})`;

                cell.title = mood.name;
            }

            cell.onclick = () => openDate(key, true);

            calendar.appendChild(cell);
        }

        $("next-month").disabled =
            saving ||
            (
                year === new Date().getFullYear() &&
                month === new Date().getMonth()
            );
    }

    async function changeMonth(offset) {
        if (saving || !user) return;

        const target = new Date(
            currentMonth.getFullYear(),
            currentMonth.getMonth() + offset,
            1
        );

        if (dateKey(target) > dateKey(new Date())) {
            return;
        }

        currentMonth = target;

        const now = new Date();

        selectedDate =
            target.getMonth() === now.getMonth() &&
            target.getFullYear() === now.getFullYear()
                ? dateKey(now)
                : dateKey(target);

        $("save-mood").disabled = true;

        await loadEntries();
    }

    $("prev-month").onclick = () => changeMonth(-1);
    $("next-month").onclick = () => changeMonth(1);

    // СТАТИСТИКА

    function renderStatistics() {
        const container = $("mood-statistics");

        container.replaceChildren();

        const list = Object.values(entries);
        const total = list.length;

        Object.entries(moods).forEach(
            ([key, mood]) => {

                const count = list.filter(
                    entry => entry.mood === key
                ).length;

                const percent = total
                    ? Math.round(count / total * 100)
                    : 0;

                const row =
                    document.createElement("div");

                row.className = "stat-row";

                const label =
                    document.createElement("div");

                label.className = "stat-label";

                const name =
                    document.createElement("span");

                name.textContent = mood.name;

                const value =
                    document.createElement("span");

                value.textContent = percent + "%";

                label.append(name, value);

                const track =
                    document.createElement("div");

                track.className = "stat-track";

                const fill =
                    document.createElement("div");

                fill.className = "stat-fill";
                fill.style.width = percent + "%";

                fill.style.background =
                    `linear-gradient(90deg,
                    ${mood.light}, ${mood.dark})`;

                track.appendChild(fill);
                row.append(label, track);
                container.appendChild(row);
            }
        );
    }

    // ЛИЧНЫЙ ДНЕВНИК

    function renderDiary() {
        const container = $("diary-list");

        container.replaceChildren();

        const list = Object.values(entries).sort(
            (a, b) =>
                b.entry_date.localeCompare(a.entry_date)
        );

        if (!list.length) {
            const empty = document.createElement("p");

            empty.className = "empty-state";

            empty.textContent =
                "Здесь появятся твои первые записи.";

            container.appendChild(empty);
            return;
        }

        list.forEach(entry => {

            const mood = moods[entry.mood];

            if (!mood) return;

            const item =
                document.createElement("article");

            item.className = "diary-item";
            item.tabIndex = 0;
            item.setAttribute("role", "button");

            const header =
                document.createElement("div");

            header.className = "diary-header";

            const name =
                document.createElement("span");

            name.className = "diary-mood";
            name.textContent = mood.name;
            name.style.color = mood.light;

            const date =
                document.createElement("span");

            date.className = "diary-date";

            date.textContent =
                formatDate(entry.entry_date);

            const note =
                document.createElement("p");

            note.className = "diary-note";

            note.textContent =
                entry.note || "Без заметки";

            header.append(name, date);
            item.append(header, note);

            item.onclick = () =>
                openDate(entry.entry_date, true);

            item.onkeydown = event => {
                if (
                    event.key === "Enter" ||
                    event.key === " "
                ) {
                    event.preventDefault();

                    openDate(entry.entry_date, true);
                }
            };

            container.appendChild(item);
        });
    }

    function renderAll() {
        renderCalendar();
        renderStatistics();
        renderDiary();
    }

    // ЛИЧНЫЙ КАБИНЕТ

    function updateProfile() {
        if (!user) return;

        const name =
            user.user_metadata?.display_name ||
            user.email?.split("@")[0] ||
            "Участник";

        $("profile-name").textContent = name;
        $("profile-name-input").value = name;
        $("profile-email").textContent =
            user.email || "";

        $("profile-avatar").textContent =
            name.charAt(0).toUpperCase();

        $("greeting").textContent =
            "ПРИВЕТ, " + name.toUpperCase();

        $("profile-created").textContent =
            "С нами с " +
            new Date(user.created_at)
                .toLocaleDateString("ru-RU");
    }

    $("profile-button").onclick = () => {
        if (!user) return;

        updateProfile();

        $("profile-status").textContent = "";

        $("profile-dialog").showModal();
    };

    $("close-profile").onclick = () => {
        $("profile-dialog").close();
    };

    $("profile-form").onsubmit = async event => {
        event.preventDefault();

        const name =
            $("profile-name-input").value.trim();

        if (!name) return;

        const button =
            event.currentTarget.querySelector("button");

        button.disabled = true;

        try {
            const { data, error } =
                await db.auth.updateUser({
                    data: {
                        display_name: name
                    }
                });

            if (error) throw error;

            user = data.user;

            updateProfile();

            $("profile-status").textContent =
                "Изменения сохранены ✨";

        } catch (error) {
            $("profile-status").textContent =
                errorMessage(error);

        } finally {
            button.disabled = false;
        }
    };

    $("logout-button").onclick = async () => {
        $("logout-button").disabled = true;

        try {
            const { error } =
                await db.auth.signOut({
                    scope: "local"
                });

            if (error) throw error;

            $("profile-dialog").close();

        } catch (error) {
            $("profile-status").textContent =
                errorMessage(error);

        } finally {
            $("logout-button").disabled = false;
        }
    };

    // УПРАВЛЕНИЕ СЕССИЕЙ

    db.auth.onAuthStateChange((event, session) => {

        if (event === "PASSWORD_RECOVERY") {
            recovering = true;
        }

        setTimeout(async () => {

            const nextUser = session?.user || null;
            const changed = user?.id !== nextUser?.id;

            if (!nextUser) {

                user = null;
                entries = {};
                recovering = false;

                loadingId++;

                $("mood-note").value = "";
                $("auth-password").value = "";
                $("save-status").textContent = "";
                $("profile-name-input").value = "";

                $("profile-dialog").close();

                $("calendar").replaceChildren();
                $("diary-list").replaceChildren();
                $("mood-statistics").replaceChildren();

                selectMood("calm");

                showScreen("auth");
                return;
            }

            user = nextUser;

            updateProfile();

            if (recovering) {
                showScreen("recovery");
                return;
            }

            if (
                changed ||
                event === "INITIAL_SESSION"
            ) {
                entries = {};
                selectedDate = dateKey(new Date());
                currentMonth = new Date();

                updateEditor();
                renderAll();

                $("save-mood").disabled = true;

                showScreen("app");

                await loadEntries();
            }

        }, 0);
    });

    setAuthMode("login");
    selectMood("calm");
}

startApp();
