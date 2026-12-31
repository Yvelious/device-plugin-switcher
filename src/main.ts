import { Notice, Plugin, requireApiVersion } from "obsidian";
import { currentDevice, PluginManager } from "./manager";
import { desired, getMode, isMode, maxDelay, Mode, Override, readSettings, Row, setOverride, Settings, Sort } from "./model";
import { labels } from "./strings";
import { SwitcherTab } from "./ui";

type Edit = (next: Settings, rows: Row[]) => void;
type Action = "startup" | "manual" | "refresh" | "external" | "edit" | "timer" | "profile";

export default class DevicePluginSwitcherPlugin extends Plugin {
	readonly text = labels();
	readonly device = currentDevice();
	settings = readSettings(null);
	deviceName = "";
	manager: PluginManager;
	private tab: SwitcherTab;
	private queue = Promise.resolve();
	private pending = 0;
	private stopped = false;
	private ready = false;
	private startupTimer?: number;
	private delays = new Map<string, number>();

	async onload(): Promise<void> {
		this.manager = new PluginManager(this.app, this.manifest.id);
		try {
			this.settings = readSettings(await this.loadData());
			const local = this.readDeviceName();
			if (typeof local === "string") this.deviceName = local;
		} catch (error) {
			this.report(error);
		}
		this.tab = new SwitcherTab(this.app, this);
		this.addSettingTab(this.tab);
		this.addCommand({
			id: "apply-current-device-state", name: this.text.apply,
			callback: () => { void this.applyDeviceState(); },
		});
		this.addCommand({
			id: "open-options", name: this.text.open,
			callback: () => {
				const { setting } = this.app as unknown as { setting?: { open(): void; openTabById(id: string): void } };
				setting?.open?.();
				setting?.openTabById?.(this.manifest.id);
			},
		});
		this.app.workspace.onLayoutReady(() => {
			if (!this.stopped) this.startupTimer = window.setTimeout(() => this.start(0), 1500);
		});
	}

	onunload(): void {
		this.stopped = true;
		window.clearTimeout(this.startupTimer);
		for (const timer of this.delays.values()) window.clearTimeout(timer);
		this.delays.clear();
	}

	private start(retry: number): void {
		if (this.stopped) return;
		if (!this.manager.ready() && retry < 5) {
			this.startupTimer = window.setTimeout(() => this.start(retry + 1), 500);
			return;
		}
		this.ready = true;
		void this.run("startup");
	}

	private get localKey(): string {
		return this.manifest.id + ":device";
	}

	// Older Obsidian versions lack vault-scoped App storage.
	private legacyKey(): string {
		const vaultId = (this.app as unknown as { appId?: string }).appId || this.app.vault.getName();
		return this.localKey + ":" + vaultId;
	}

	private readDeviceName(): unknown {
		if (requireApiVersion("1.8.7")) return this.app.loadLocalStorage(this.localKey);
		return window.localStorage.getItem(this.legacyKey());
	}

	setDeviceName(input: string): Promise<void> {
		const name = input.trim();
		if (name.length > 48) {
			new Notice(this.text.invalidName);
			return Promise.resolve();
		}
		return this.run("profile", undefined, () => {
			if (requireApiVersion("1.8.7")) this.app.saveLocalStorage(this.localKey, name || null);
			else window.localStorage.setItem(this.legacyKey(), name);
			this.deviceName = name;
		});
	}

	onExternalSettingsChange(): Promise<void> {
		return this.run("external");
	}

	applyDeviceState(): Promise<void> {
		return this.run("manual");
	}

	refresh(): Promise<void> {
		return this.run("refresh");
	}

	setSort(sort: Sort): Promise<void> {
		return this.run("edit", undefined, next => { next.sortBy = sort; });
	}

	setAssignment(id: string, mode: Mode): Promise<void> {
		return this.run("edit", id, (next, rows) => {
			const row = rows.find(item => item.id === id);
			if (!row || !isMode(mode) || (row.isDesktopOnly && (mode === "mobile" || mode === "both"))) return;
			next.assignments[id] = mode;
		});
	}

	setRule(id: string, profile: string, rule: Override): Promise<void> {
		return this.run("edit", undefined, (next, rows) => {
			const row = rows.find(item => item.id === id);
			if (!row || !(profile === "phone" || profile === "tablet" || profile.startsWith("device:"))) return;
			if (row.isDesktopOnly && rule === "on" && (!profile.startsWith("device:") || this.device !== "desktop")) return;
			setOverride(next, profile, id, rule);
		});
	}

	setDelay(id: string, seconds: number): Promise<void> {
		if (!Number.isInteger(seconds) || seconds < 0 || seconds > maxDelay) {
			new Notice(this.text.invalid);
			this.tab.refreshTable();
			return Promise.resolve();
		}
		return this.run("edit", undefined, next => {
			if (seconds) next.delays[id] = seconds;
			else delete next.delays[id];
		});
	}

	isWaiting(id: string): boolean {
		return this.delays.has(id);
	}

	isReady(): boolean {
		return this.ready;
	}

	wants(row: Row): boolean {
		return desired(this.settings, row, this.device, this.deviceName);
	}

	private report(error: unknown): void {
		console.error("[Device Extensions Switcher]", error);
		new Notice(this.text.failed);
	}

	// Read, modify, write and switch in order, even while a previous plugin is loading.
	private run(action: Action, id?: string, edit?: Edit): Promise<void> {
		if (this.stopped) return Promise.resolve();
		this.pending++;
		this.tab.busy(true);
		this.queue = this.queue.then(async () => {
			try {
				if (!this.stopped) await this.execute(action, id, edit);
			} catch (error) {
				this.report(error);
			} finally {
				this.pending--;
				if (!this.stopped && !this.pending) {
					this.tab.busy(false);
					this.tab.refreshTable();
				}
			}
		}).catch(error => this.report(error));
		return this.queue;
	}

	private async execute(action: Action, id?: string, edit?: Edit): Promise<void> {
		// Read the latest synced document before each edit, patch only the requested field.
		const raw: unknown = await this.loadData();
		if (raw == null && Object.keys(this.settings.assignments).length) {
			throw new Error("Settings file disappeared during the session");
		}
		const next = readSettings(raw);
		if (this.stopped) return;
		if (!this.ready || !this.manager.ready()) {
			this.settings = next;
			if (action !== "external") new Notice(this.ready ? this.text.unavailable : this.text.loading);
			return;
		}
		const rows = this.manager.rows();
		const previousName = this.deviceName;
		const before = JSON.stringify(next);
		edit?.(next, rows);
		if (action === "startup" || action === "manual" || action === "refresh") {
			for (const row of rows) {
				// Only a desktop can supply an initial state for desktop-only plugins.
				if (!next.assignments[row.id] && (!row.isDesktopOnly || this.device === "desktop")) {
					next.assignments[row.id] = getMode(next, row);
				}
			}
		}
		if (JSON.stringify(next) !== before) await this.saveData(next);
		if (this.stopped) return;
		const previous = this.settings;
		this.settings = next;

		let changed = 0;
		const errors: string[] = [];
		for (const row of rows) {
			if (this.stopped) return;
			const key = row.id;
			const target = this.wants(row);
			const was = desired(previous, row, this.device, previousName);
			const waiting = this.delays.has(key);
			const reschedule = waiting && next.delays[key] !== previous.delays[key];
			const explicit = id === key && (action === "timer" || (action === "edit" && !waiting));
			// Changing a different profile or a masked base mode must leave an active delay intact.
			if (!(explicit || action === "startup" || action === "manual" || reschedule || target !== was)) continue;
			this.cancelDelay(key);
			if (this.manager.enabled(key) === target) continue;
			if (target && next.delays[key] && (action === "startup" || (reschedule && !explicit && action !== "manual"))) {
				this.schedule(key, next.delays[key]);
				continue;
			}
			try {
				if (await this.manager.switch(row, target)) changed++;
			} catch (error) {
				console.error("[Device Extensions Switcher]", key, error);
				errors.push(row.name);
			}
		}
		if (errors.length) new Notice(this.text.errors + " · " + errors.join(", "));
		else if (action === "manual") new Notice(this.text.done + " · " + this.text.changed + " " + changed);
	}

	private cancelDelay(id: string): void {
		window.clearTimeout(this.delays.get(id));
		this.delays.delete(id);
	}

	private schedule(id: string, seconds: number): void {
		const handle = window.setTimeout(() => {
			if (this.delays.get(id) !== handle) return;
			this.delays.delete(id);
			void this.run("timer", id);
		}, seconds * 1000);
		this.delays.set(id, handle);
	}
}
