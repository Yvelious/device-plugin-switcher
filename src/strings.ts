import { getLanguage, requireApiVersion } from "obsidian";

const en = {
	apply: "Apply current device state", open: "Open options",
	tagline: "Simply switch. Nothing else.", current: "Current", plugin: "Plugin", mode: "Mode",
	both: "Both", desktop: "Desktop only", mobile: "Mobile only", disabled: "Disabled",
	pc: "Desktop", phone: "Phone", tablet: "Tablet", handheld: "Mobile",
	enabled: "Enabled", on: "On", off: "Off", inherit: "Inherit",
	search: "Search by name or ID", all: "All modes", status: "Status", any: "All states",
	mismatch: "Mismatches", sort: "Sort by", name: "Name", id: "Plugin ID",
	advanced: "Devices and startup", profile: "Edit rules for", base: "All devices",
	device: "This device", save: "Save", localName: "Device name (optional)",
	profileHint: "A named device takes priority over phone or tablet rules, then the shared mode. The name is local. Names used in rules sync with settings.",
	delay: "Delay (s)", timing: "Startup delays", delayHint: "Wait 0–300 seconds before enabling an inactive plugin at startup. Already running plugins are unaffected.",
	refresh: "Refresh", none: "No matching plugins.", working: "Applying…", waiting: "Waiting",
	failed: "Could not read or save settings. Check the console.", unavailable: "Plugin manager unavailable. Try Refresh.",
	errors: "Could not switch", done: "Applied", changed: "Changed", installed: "Installed",
	sync: "Sync the plugin settings between devices to share rules. Changes apply here immediately.",
	table: "Plugin assignments", invalid: "Enter a whole number from 0 to 300.", override: "Override",
	loading: "Waiting for Obsidian to finish loading…", invalidName: "Use up to 48 characters.",
};

type Labels = typeof en;

const ru: Labels = {
	apply: "Применить правила устройства", open: "Открыть настройки",
	tagline: "Просто переключайте плагины.", current: "Сейчас", plugin: "Плагин", mode: "Режим",
	both: "Везде", desktop: "Только компьютер", mobile: "Только мобильные", disabled: "Выключен",
	pc: "Компьютер", phone: "Телефон", tablet: "Планшет", handheld: "Мобильное устройство",
	enabled: "Включён", on: "Включить", off: "Выключить", inherit: "Наследовать",
	search: "Поиск по названию или ID", all: "Все режимы", status: "Состояние", any: "Все состояния",
	mismatch: "Несовпадения", sort: "Сортировка", name: "Название", id: "ID плагина",
	advanced: "Устройства и запуск", profile: "Профиль", base: "Все устройства",
	device: "Это устройство", save: "Сохранить", localName: "Имя устройства (необязательно)",
	profileHint: "Правило для имени важнее правила телефона или планшета, затем действует общий режим. Выбор имени локальный. Имена в правилах синхронизируются.",
	delay: "Пауза (с)", timing: "Задержка запуска", delayHint: "От 0 до 300 секунд перед включением неактивного плагина при запуске. Уже запущенные плагины продолжат работу.",
	refresh: "Обновить", none: "Подходящих плагинов нет.", working: "Применяю…", waiting: "Ожидает",
	failed: "Не удалось прочитать или сохранить настройки. Подробности в консоли.", unavailable: "Менеджер плагинов недоступен. Нажмите «Обновить».",
	errors: "Не удалось переключить", done: "Правила применены", changed: "Изменено", installed: "Установлено",
	sync: "Синхронизируйте настройки плагина для общих правил. На этом устройстве изменения применяются сразу.",
	table: "Режимы плагинов", invalid: "Введите целое число от 0 до 300.", override: "Исключение",
	loading: "Ожидание загрузки Obsidian…", invalidName: "Используйте не более 48 символов.",
};

const de: Labels = {
	apply: "Geräteregeln anwenden", open: "Optionen öffnen",
	tagline: "Einfach umschalten.", current: "Aktuell", plugin: "Plugin", mode: "Modus",
	both: "Beide", desktop: "Nur Desktop", mobile: "Nur mobil", disabled: "Deaktiviert",
	pc: "Desktop", phone: "Smartphone", tablet: "Tablet", handheld: "Mobilgerät",
	enabled: "Aktiviert", on: "Ein", off: "Aus", inherit: "Übernehmen",
	search: "Nach Name oder ID suchen", all: "Alle Modi", status: "Status", any: "Alle Zustände",
	mismatch: "Abweichungen", sort: "Sortieren nach", name: "Name", id: "Plugin-ID",
	advanced: "Geräte und Start", profile: "Regeln für", base: "Alle Geräte",
	device: "Dieses Gerät", save: "Speichern", localName: "Gerätename (optional)",
	profileHint: "Gerätenamen haben Vorrang vor Smartphone- und Tablet-Regeln. Danach gilt der gemeinsame Modus. Die Auswahl ist lokal. Namen in Regeln werden synchronisiert.",
	delay: "Wartezeit (s)", timing: "Startverzögerung", delayHint: "Beim Start 0–300 Sekunden warten, bevor ein inaktives Plugin aktiviert wird. Bereits aktive Plugins laufen weiter.",
	refresh: "Aktualisieren", none: "Keine passenden Plugins.", working: "Wird angewendet…", waiting: "Wartet",
	failed: "Einstellungen konnten nicht gelesen oder gespeichert werden. Siehe Konsole.", unavailable: "Plugin-Verwaltung nicht verfügbar. Bitte aktualisieren.",
	errors: "Umschalten fehlgeschlagen", done: "Angewendet", changed: "Geändert", installed: "Installiert",
	sync: "Synchronisiere die Plugin-Einstellungen für gemeinsame Regeln. Änderungen gelten hier sofort.",
	table: "Plugin-Zuordnung", invalid: "Gib eine ganze Zahl von 0 bis 300 ein.", override: "Ausnahme",
	loading: "Obsidian wird geladen…", invalidName: "Verwende höchstens 48 Zeichen.",
};

export function labels(): Labels {
	const language = (requireApiVersion("1.8.7") ? getLanguage() : window.navigator.language) || "en";
	return ({ ru, de } as Record<string, Labels>)[language.split("-")[0]] ?? en;
}
