const { buildSync } = require("esbuild");
const { createWindow } = require("@mixmark-io/domino");
const manifest = require("../manifest.json");
const assert = require("node:assert/strict");

const source = buildSync({
	entryPoints: ["src/main.ts"], bundle: true, external: ["obsidian"],
	write: false, format: "cjs", target: "es2018",
}).outputFiles[0].text;

function installDom(window) {
	const proto = window.HTMLElement.prototype;
	proto.createEl = function (tag, options = {}) {
		const el = this.ownerDocument.createElement(tag);
		for (const [key, val] of Object.entries(options.attr || {})) el.setAttribute(key, val);
		for (const key of ["value", "type", "placeholder"]) {
			if (options[key] !== undefined) el.setAttribute(key, options[key]);
		}
		// Domino assumes every radio is in a form and omits the change event.
		if (options.type === "radio") {
			Object.defineProperty(el, "click", { value() {
				if (el.disabled || el.checked) return;
				for (const other of Array.from(el.ownerDocument.querySelectorAll("input"))) {
					if (other.name === el.name) other.checked = other === el;
				}
				const event = window.document.createEvent("Event");
				event.initEvent("change", true, true);
				el.dispatchEvent(event);
			} });
		}
		if (options.cls) el.className = options.cls;
		if (options.text) el.textContent = options.text;
		this.appendChild(el);
		return el;
	};
	proto.createDiv = function (opts) { return this.createEl("div", opts); };
	proto.createSpan = function (opts) { return this.createEl("span", opts); };
	proto.addClass = function (cls) { this.classList.add(cls); };
	proto.empty = function () { this.textContent = ""; };
	proto.setText = function (text) { this.textContent = text; };
}

class Setting {
	constructor(container) { this.container = container; }
	setName(name) { this.name = name; return this; }
	setDesc() { return this; }
	setHeading() { this.container.createDiv({ cls: "setting-item-heading", text: this.name }); return this; }
	addText() { return this; }
	addToggle() { return this; }
	addButton() { return this; }
}

async function host({
	device = "desktop", name = "", language = "en", legacyApp = false, enabled = [], desktopOnly = false,
	data = {}, extra = false, autoStart = true,
} = {}) {
	const window = createWindow("<html><body></body></html>");
	installDom(window);
	const { document } = window;
	const local = new Map([["device-plugin-switcher:device:Mock vault", name]]);
	if (legacyApp) {
		Object.defineProperty(window.navigator, "language", { value: language });
		Object.defineProperty(window, "localStorage", {
			value: { getItem: key => local.get(key) ?? null, setItem: (key, value) => local.set(key, value) },
		});
	}
	const timers = new Map();
	let serial = 0;
	window.setTimeout = (fn, delay) => { timers.set(++serial, { fn, delay }); return serial; };
	window.clearTimeout = key => timers.delete(key);
	const notices = [], calls = [], writes = [], errors = [];
	const obsidian = {
		Plugin: class {}, PluginSettingTab: class { containerEl = document.body; }, Setting,
		Platform: { isDesktop: device === "desktop", isMobile: device !== "desktop",
			isPhone: device === "phone", isTablet: device === "tablet" },
		requireApiVersion: () => !legacyApp,
		...(legacyApp ? {} : { getLanguage: () => language }),
		Notice: class { constructor(message) { notices.push(message); } },
	};
	const mod = { exports: {} };
	new Function("module", "exports", "require", "window", "document", "console", source)(
		mod, mod.exports, id => { assert.equal(id, "obsidian"); return obsidian; },
		window, document, { error: (...args) => errors.push(args) },
	);
	const p = new mod.exports.default();
	const manager = {
		manifests: { [manifest.id]: manifest, a: { id: "a", name: "Alpha", isDesktopOnly: desktopOnly },
			...(extra ? { b: { id: "b", name: "Beta" } } : {}) },
		enabledPlugins: new Set([manifest.id, ...enabled]),
		async enablePlugin(id) { calls.push("+" + id); this.enabledPlugins.add(id); },
		async disablePlugin(id) { calls.push("-" + id); this.enabledPlugins.delete(id); },
		enablePluginAndSave() { calls.push("persist"); },
		disablePluginAndSave() { calls.push("persist"); },
		saveEnabledPlugins() { calls.push("persist"); },
	};
	const disk = { data: structuredClone(data), name };
	let ready;
	const app = {
		plugins: manager, workspace: { onLayoutReady(callback) { ready = callback; } },
		vault: { getName: () => "Mock vault" },
		...(legacyApp ? {} : {
			loadLocalStorage: () => disk.name, saveLocalStorage: (_, value) => { disk.name = value; },
		}),
	};
	Object.assign(p, {
		app, manifest, loadData: async () => structuredClone(disk.data),
		saveData: async value => { disk.data = structuredClone(value); writes.push(disk.data); },
		addCommand() {}, addSettingTab() {},
	});
	await p.onload();
	async function fire(delay) {
		const entry = [...timers].find(([, time]) => time.delay === delay);
		assert.ok(entry, "Missing timer " + delay);
		timers.delete(entry[0]);
		entry[1].fn();
		await p.queue;
	}
	if (autoStart) { ready(); await fire(1500); }
	function change(el, value) {
		el.value = value;
		const event = document.createEvent("Event");
		event.initEvent("change", true, true);
		el.dispatchEvent(event);
		return p.queue;
	}
	return { p, manager, disk, document, local, calls, writes, timers, errors, notices, ready, fire, change };
}

module.exports = host;
