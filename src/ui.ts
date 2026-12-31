import { App, Platform, PluginSettingTab, Setting, type SettingDefinitionItem } from "obsidian";
import type Switcher from "./main";
import { appendBrandLogo } from "./logo";
import { getMode, maxDelay, Mode, modes, Override, Row, Sort } from "./model";

type Options = Array<[string, string]>;

function select(parent: HTMLElement, label: string, options: Options, current: string, change: (value: string) => void) {
	const input = parent.createEl("select", { attr: { "aria-label": label } });
	for (const [value, text] of options) input.createEl("option", { value, text });
	input.value = current;
	input.addEventListener("change", () => change(input.value));
	return input;
}

export class SwitcherTab extends PluginSettingTab {
	private search = "";
	private mode = "";
	private status = "";
	private profile = "";
	private showDelay = false;
	private mount: HTMLElement | null = null;
	private deviceName = "";
	private indicator: HTMLElement;
	private summary: HTMLElement;
	private wrapper: HTMLElement;
	private sort: HTMLSelectElement;
	private body: HTMLTableSectionElement;
	private header: HTMLTableRowElement;
	private empty: HTMLElement;
	private columns = "";
	private cache = new Map<string, { el: HTMLTableRowElement; signature: string }>();

	constructor(app: App, private switcher: Switcher) {
		super(app, switcher);
	}

	hide(): void {
		this.mount = null;
		this.cache.clear();
	}

	busy(active: boolean): void {
		if (!this.mount) return;
		this.indicator.setText(active ? this.switcher.text.working : "");
		this.wrapper.setAttribute("aria-busy", String(active));
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		const t = this.switcher.text;
		return [{
			name: t.table,
			aliases: [t.localName, t.timing, t.search, t.sort, t.profile],
			render: setting => {
				// This custom table owns its controls and saves through the serialized edit queue.
				const host = setting.settingEl;
				host.empty();
				host.addClass("dps-settings-host");
				const root = host.createDiv();
				this.renderPanel(root);
				return () => {
					if (this.mount === root) this.hide();
				};
			},
		}];
	}

	// Obsidian before 1.13 only calls display().
	display(): void {
		this.renderPanel(this.containerEl);
	}

	private renderPanel(root: HTMLElement): void {
		const p = this.switcher;
		const t = p.text;
		this.mount = root;
		this.columns = "";
		this.cache.clear();
		this.deviceName = p.deviceName;
		if (this.profile.startsWith("device:") && this.profile !== "device:" + p.deviceName) this.profile = "";
		root.empty();
		root.addClass("dps-settings");
		const brand = root.createDiv({ cls: "dps-brand" });
		const logo = brand.createDiv({ cls: "dps-brand-logo", attr: { "aria-hidden": "true" } });
		appendBrandLogo(logo);
		const copy = brand.createDiv({ cls: "dps-brand-copy" });
		copy.createDiv({ cls: "dps-brand-title", text: "Device Extensions Switcher" });
		copy.createDiv({ cls: "dps-brand-tagline", text: t.tagline });
		const device = p.device === "desktop" ? t.pc : p.device === "mobile" ? t.handheld : t[p.device];
		copy.createDiv({ text: [t.device, device, p.deviceName].filter(Boolean).join(" · ") });
		root.createDiv({ cls: "dps-sync-note", text: t.sync });

		const details = root.createEl("details", { cls: "dps-advanced" });
		details.createEl("summary", { text: t.advanced });
		details.open = Boolean(this.profile || this.showDelay);
		let name = p.deviceName;
		new Setting(details).setName(t.localName).setDesc(t.profileHint)
			.addText(input => {
				input.inputEl.maxLength = 48;
				input.setValue(name).onChange(value => { name = value; });
			})
			.addButton(button => button.setButtonText(t.save).onClick(() => { void p.setDeviceName(name); }));
		new Setting(details).setName(t.timing).setDesc(t.delayHint)
			.addToggle(toggle => toggle.setValue(this.showDelay).onChange(value => {
				this.showDelay = value;
				this.refreshTable();
			}));

		new Setting(root).setName(t.table).setHeading();
		const filters = root.createDiv({ cls: "dps-filters" });
		const search = filters.createEl("input", { type: "search", placeholder: t.search, attr: { "aria-label": t.search } });
		search.value = this.search;
		search.addEventListener("input", () => { this.search = search.value; this.refreshTable(); });
		const profiles: Options = [["", t.base], ["phone", t.phone], ["tablet", t.tablet]];
		if (p.deviceName) profiles.push(["device:" + p.deviceName, p.deviceName]);
		select(filters, t.profile, profiles, this.profile, value => { this.profile = value; this.refreshTable(); });
		const modeOptions: Options = modes.map(mode => [mode, t[mode]]);
		select(filters, t.mode, [["", t.all], ...modeOptions], this.mode, value => { this.mode = value; this.refreshTable(); });
		select(filters, t.status, [["", t.any], ["on", t.enabled], ["off", t.disabled], ["mismatch", t.mismatch]],
			this.status, value => { this.status = value; this.refreshTable(); });
		this.sort = select(filters, t.sort, [["name", t.name], ["id", t.id], ["status", t.current]],
			p.settings.sortBy, value => { void p.setSort(value as Sort); });
		filters.createEl("button", { text: t.refresh }).addEventListener("click", () => { void p.refresh(); });
		this.indicator = root.createDiv({ cls: "dps-indicator", attr: { role: "status" } });
		this.summary = root.createDiv({ cls: "dps-summary" });
		const deviceClass = Platform.isMobile ? "mobile" : "desktop";
		this.wrapper = root.createDiv({ cls: "dps-table-wrapper dps-table-wrapper-" + deviceClass });
		const table = this.wrapper.createEl("table", { cls: "dps-table dps-table-" + deviceClass, attr: { "aria-label": t.table } });
		this.header = table.createEl("thead").createEl("tr");
		this.body = table.createEl("tbody");
		this.empty = root.createDiv({ cls: "dps-empty" });
		this.refreshTable();
	}

	refreshTable(): void {
		if (!this.mount) return;
		const p = this.switcher;
		const t = p.text;
		if (this.deviceName !== p.deviceName) {
			this.renderPanel(this.mount);
			return;
		}
		const top = this.wrapper.scrollTop;
		const left = this.wrapper.scrollLeft;
		const sort = p.settings.sortBy;
		this.sort.value = sort;
		const compact = Platform.isMobile || Boolean(this.profile);
		const headings = [t.plugin, t.current];
		if (compact) headings.push(this.profile ? t.override : t.mode);
		else headings.push(...modes.map(mode => t[mode]));
		if (this.showDelay) headings.push(t.delay);
		const columns = JSON.stringify([headings, this.profile]);
		if (columns !== this.columns) {
			this.columns = columns;
			this.cache.clear();
			this.body.empty();
			this.header.empty();
			for (const text of headings) this.header.createEl("th", { text, attr: { scope: "col" } });
		}

		const rows = p.manager.rows();
		const query = this.search.trim().toLowerCase();
		const counts = { both: 0, desktop: 0, mobile: 0, disabled: 0 };
		const filtered = rows.filter(row => {
			const mode = getMode(p.settings, row);
			counts[mode]++;
			if (query && !(row.name + " " + row.id).toLowerCase().includes(query)) return false;
			if (this.mode && this.mode !== mode) return false;
			if (this.status === "mismatch") return row.enabled !== p.wants(row);
			return !this.status || row.enabled === (this.status === "on");
		});
		filtered.sort((a, b) => {
			if (sort === "id") return a.id.localeCompare(b.id);
			if (sort === "status" && a.enabled !== b.enabled) return Number(b.enabled) - Number(a.enabled);
			return a.name.localeCompare(b.name);
		});
		this.summary.setText([t.installed + " " + filtered.length + "/" + rows.length,
			...modes.map(mode => t[mode] + " " + counts[mode])].join(" · "));
		this.empty.hidden = filtered.length > 0;
		this.empty.setText(!p.isReady() ? t.loading : p.manager.ready() ? t.none : t.unavailable);

		// Keep unchanged DOM nodes, including keyboard focus and the scrolling container.
		const visible = new Set(filtered.map(row => row.id));
		for (const [id, entry] of this.cache) {
			if (!visible.has(id)) { entry.el.remove(); this.cache.delete(id); }
		}
		filtered.forEach((row, index) => {
			const mode = getMode(p.settings, row);
			const rule = p.settings.overrides[this.profile]?.[row.id];
			const signature = JSON.stringify([row, mode, rule, p.wants(row), p.isWaiting(row.id), p.settings.delays[row.id], p.isReady()]);
			let cached = this.cache.get(row.id);
			if (cached?.signature !== signature) {
				const active = this.body.ownerDocument.activeElement;
				const focus = cached && active && cached.el.contains(active) ? active.getAttribute("data-control") : undefined;
				const el = this.renderRow(row, mode, compact);
				if (cached) cached.el.replaceWith(el);
				cached = { el, signature };
				this.cache.set(row.id, cached);
				if (focus) el.querySelector<HTMLElement>('[data-control="' + focus + '"]')?.focus({ preventScroll: true });
			}
			const at = this.body.children.item(index);
			if (at !== cached.el) this.body.insertBefore(cached.el, at);
		});
		this.wrapper.scrollTop = top;
		this.wrapper.scrollLeft = left;
	}

	private renderRow(row: Row, mode: Mode, compact: boolean): HTMLTableRowElement {
		const p = this.switcher;
		const t = p.text;
		const el = this.body.createEl("tr");
		const info = el.createEl("td", { cls: "dps-plugin-cell" });
		info.createDiv({ cls: "dps-plugin-name", text: row.name });
		info.createDiv({ cls: "dps-plugin-id", text: row.id });
		const badges = info.createDiv({ cls: "dps-badges" });
		if (row.version) badges.createSpan({ cls: "dps-badge", text: "v" + row.version });
		if (row.isDesktopOnly) badges.createSpan({ cls: "dps-badge dps-warning", text: t.desktop });
		const waiting = p.isWaiting(row.id);
		const mismatch = p.wants(row) !== row.enabled;
		const state = row.enabled ? t.enabled : t.disabled;
		el.createEl("td", {
			text: waiting ? t.waiting : state + (mismatch ? " ⚠" : ""),
			cls: mismatch ? "dps-warning" : row.enabled ? "dps-current-enabled" : "dps-current-disabled",
			attr: { title: mismatch ? t.mismatch : state },
		});
		const blocked = (value: Mode) => row.isDesktopOnly && (value === "mobile" || value === "both");
		// Force stale inputs back to their saved value even if an edit fails.
		const dirty = () => { const entry = this.cache.get(row.id); if (entry) entry.signature = ""; };
		if (compact) {
			const cell = el.createEl("td", { cls: "dps-mode-select-cell" });
			const profile = this.profile;
			const modeLabel = profile ? t.override : t.mode;
			if (Platform.isMobile) cell.createSpan({ cls: "dps-field-label", text: modeLabel, attr: { "aria-hidden": "true" } });
			const rule = p.settings.overrides[profile]?.[row.id];
			const value = rule === undefined ? "inherit" : rule ? "on" : "off";
			const options: Options = profile ? [["inherit", t.inherit], ["on", t.on], ["off", t.off]] : modes.map(m => [m, t[m]]);
			const input = select(cell, row.name + " · " + modeLabel, options, profile ? value : mode, next => {
				dirty();
				if (profile) void p.setRule(row.id, profile, next as Override);
				else void p.setAssignment(row.id, next as Mode);
			});
			input.setAttribute("data-control", "select");
			input.disabled = !p.isReady();
			input.addClass("dps-mode-select");
			for (const option of Array.from(input.options)) {
				option.disabled = profile ? row.isDesktopOnly && option.value === "on" &&
					(!profile.startsWith("device:") || p.device !== "desktop") : blocked(option.value as Mode);
			}
		} else {
			for (const value of modes) {
				const cell = el.createEl("td", { cls: "dps-mode-cell" });
				if (mode === value) cell.addClass("dps-mode-cell-selected");
				const radio = cell.createEl("input", { type: "radio", attr: { "aria-label": row.name + " · " + t[value] } });
				radio.setAttribute("data-control", value);
				radio.name = "dps-mode-" + row.id;
				radio.value = value;
				radio.checked = mode === value;
				radio.disabled = blocked(value) || !p.isReady();
				if (!radio.disabled) cell.addClass("dps-clickable");
				cell.addEventListener("click", event => {
					if (event.target !== radio && !radio.disabled) { radio.focus(); radio.click(); }
				});
				radio.addEventListener("change", () => {
					if (radio.checked) { dirty(); void p.setAssignment(row.id, value); }
				});
			}
		}
		if (this.showDelay) {
			const cell = el.createEl("td");
			if (Platform.isMobile) cell.createSpan({ cls: "dps-field-label", text: t.delay, attr: { "aria-hidden": "true" } });
			const input = cell.createEl("input", { type: "number", cls: "dps-delay",
				attr: { min: "0", max: String(maxDelay), step: "1", "aria-label": row.name + " · " + t.delay } });
			input.value = String(p.settings.delays[row.id] ?? 0);
			input.setAttribute("data-control", "delay");
			input.disabled = !p.isReady();
			input.addEventListener("change", () => { dirty(); void p.setDelay(row.id, input.valueAsNumber); });
		}
		return el;
	}
}
