import { App, Platform } from "obsidian";
import { Device, Row } from "./model";

interface Manifest {
	id: string;
	name?: string;
	version?: string;
	isDesktopOnly?: boolean;
}

// Obsidian's internal API is isolated here. Only session methods are exposed.
interface Manager {
	manifests?: Record<string, Manifest> | Map<string, Manifest>;
	enabledPlugins?: Set<string>;
	plugins?: Record<string, unknown>;
	enablePlugin?(id: string): Promise<unknown> | void;
	disablePlugin?(id: string): Promise<unknown> | void;
}

export function currentDevice(): Device {
	if (Platform.isTablet) return "tablet";
	if (Platform.isPhone) return "phone";
	return Platform.isMobileApp || Platform.isMobile ? "mobile" : "desktop";
}

export class PluginManager {
	constructor(private app: App, private self: string) {}

	private get api(): Manager | undefined {
		return (this.app as App & { plugins?: Manager }).plugins;
	}

	ready(): boolean {
		const api = this.api;
		if (!api?.manifests || !(api.enabledPlugins || api.plugins)) return false;
		return api.manifests instanceof Map ? api.manifests.size > 0 : Object.keys(api.manifests).length > 0;
	}

	enabled(id: string): boolean {
		const api = this.api;
		// Session-only switches change loaded instances without updating enabledPlugins.
		if (!api?.plugins) return api?.enabledPlugins?.has(id) ?? false;
		return Object.prototype.hasOwnProperty.call(api.plugins, id) && Boolean(api.plugins[id]);
	}

	rows(): Row[] {
		const manifests = this.api?.manifests;
		if (!manifests) return [];
		const list = manifests instanceof Map ? Array.from(manifests.values()) : Object.values(manifests);
		return list.filter(item => item?.id && item.id !== this.self).map(item => ({
			id: item.id, name: item.name || item.id, version: item.version || "",
			isDesktopOnly: Boolean(item.isDesktopOnly), enabled: this.enabled(item.id),
		}));
	}

	async switch(row: Row, enable: boolean): Promise<boolean> {
		if (row.id === this.self || this.enabled(row.id) === enable) return false;
		const api = this.api;
		const method = enable ? "enablePlugin" : "disablePlugin";
		const fn = api?.[method];
		if (!fn) throw new Error("Missing plugin manager method " + method);
		const result = await fn.call(api, row.id);
		if (result === false || this.enabled(row.id) !== enable) throw new Error(method + " failed for " + row.id);
		return true;
	}
}
