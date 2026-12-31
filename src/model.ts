export const modes = ["both", "desktop", "mobile", "disabled"] as const;
export type Mode = typeof modes[number];
export type Override = "inherit" | "on" | "off";
export type Sort = "name" | "id" | "status";
export type Device = "desktop" | "phone" | "tablet" | "mobile";
export const maxDelay = 300;

export interface Settings {
	version: number;
	assignments: Record<string, Mode>;
	overrides: Record<string, Record<string, boolean>>;
	delays: Record<string, number>;
	sortBy: Sort;
}

export interface Row {
	id: string;
	name: string;
	version: string;
	isDesktopOnly: boolean;
	enabled: boolean;
}

export function isMode(value: unknown): value is Mode {
	return modes.some(mode => value === mode);
}

function entries(value: unknown): [string, unknown][] {
	if (value === undefined) return [];
	if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid settings object");
	return Object.entries(value as Record<string, unknown>);
}

function dictionary<T>(): Record<string, T> {
	const result: Record<string, T> = {};
	Object.setPrototypeOf(result, null);
	return result;
}

export function readSettings(value: unknown): Settings {
	const data = dictionary<unknown>();
	for (const [key, val] of entries(value ?? {})) data[key] = val;
	if (typeof data.version === "number" && data.version > 4) throw new Error("Unsupported settings version");
	const settings: Settings = {
		version: 4, assignments: dictionary(), overrides: dictionary(),
		delays: dictionary(), sortBy: data.sortBy === "id" || data.sortBy === "status" ? data.sortBy : "name",
	};
	for (const [id, mode] of entries(data.assignments)) {
		if (isMode(mode)) settings.assignments[id] = mode;
	}
	for (const [profile, rules] of entries(data.overrides)) {
		const clean = dictionary<boolean>();
		for (const [id, enabled] of entries(rules)) {
			if (typeof enabled === "boolean") clean[id] = enabled;
		}
		settings.overrides[profile] = clean;
	}
	for (const [id, seconds] of entries(data.delays)) {
		if (typeof seconds === "number" && Number.isInteger(seconds) && seconds > 0 && seconds <= maxDelay) {
			settings.delays[id] = seconds;
		}
	}
	return settings;
}

export function getMode(settings: Settings, row: Row): Mode {
	const mode = settings.assignments[row.id];
	if (row.isDesktopOnly) {
		if (mode) return mode === "desktop" || mode === "both" ? "desktop" : "disabled";
		return row.enabled ? "desktop" : "disabled";
	}
	return mode ?? (row.enabled ? "both" : "disabled");
}

export function desired(settings: Settings, row: Row, device: Device, name: string): boolean {
	if (row.isDesktopOnly && device !== "desktop") return false;
	const named = name ? settings.overrides["device:" + name]?.[row.id] : undefined;
	if (named !== undefined) return named;
	const override = settings.overrides[device]?.[row.id];
	if (override !== undefined && (device === "phone" || device === "tablet")) return override;
	const mode = getMode(settings, row);
	return mode === "both" || mode === (device === "desktop" ? "desktop" : "mobile");
}

export function setOverride(settings: Settings, profile: string, id: string, value: Override): void {
	const rules = settings.overrides[profile] ??= dictionary<boolean>();
	if (value === "inherit") {
		delete rules[id];
		if (!Object.keys(rules).length) delete settings.overrides[profile];
	} else {
		rules[id] = value === "on";
	}
}
