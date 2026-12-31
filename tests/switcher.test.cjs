const test = require("node:test");
const assert = require("node:assert/strict");
const host = require("./host.cjs");

test("all modes, self-protection, session-only calls and idempotent apply", async () => {
	for (const device of ["phone", "tablet", "desktop"]) {
		for (const mode of ["both", "mobile", "desktop", "disabled"]) {
			const want = mode === "both" || mode === (device === "desktop" ? "desktop" : "mobile");
			const data = { version: 3, assignments: { a: mode, "device-plugin-switcher": "disabled" }, applyMode: "persistent" };
			const { p, calls, manager } = await host({ device, data, enabled: want ? [] : ["a"] });
			await p.applyDeviceState();
			assert.equal(manager.enabledPlugins.has("a"), want);
			assert.deepEqual(calls, [want ? "+a" : "-a"]);
		}
	}
});

test("session switches and manual apply use loaded instances even when the shared list stays fixed", async () => {
	const data = { assignments: { a: "desktop", b: "both" } };
	const { p, manager, ready, fire, calls, errors, document } = await host({
		device: "phone", data, enabled: ["a", "b"], extra: true, autoStart: false,
	});
	manager.plugins = { a: {}, b: {} };
	manager.disablePlugin = async id => { calls.push("-" + id); delete manager.plugins[id]; };
	manager.enablePlugin = async id => { calls.push("+" + id); manager.plugins[id] = {}; };
	ready();
	await fire(1500);
	p.tab.display();
	assert.equal(document.querySelectorAll(".dps-current-disabled").length, 1);
	assert.deepEqual(errors, []);

	delete manager.plugins.b;
	await p.applyDeviceState();
	await p.applyDeviceState();
	assert.deepEqual(calls, ["-a", "+b"]);
	assert.deepEqual(Object.keys(manager.plugins), ["b"]);
	assert.deepEqual(errors, []);
});

test("disabled desktop plugins stay disabled, even with no settings", async () => {
	const { disk, calls } = await host({ desktopOnly: true });
	assert.equal(disk.data.assignments.a, "disabled");
	assert.deepEqual(calls, []);
});

test("layout and manager readiness precede first write", async () => {
	const { manager, timers, writes, ready, fire, disk } = await host({ autoStart: false });
	assert.equal(timers.size, 0);
	ready();
	const manifests = manager.manifests;
	manager.manifests = {};
	await fire(1500);
	assert.equal(writes.length, 0);
	manager.enabledPlugins.add("a");
	manager.manifests = new Map(Object.entries(manifests));
	await fire(500);
	assert.equal(disk.data.assignments.a, "both");
});

test("last click wins while an earlier enable is suspended", async () => {
	const { p, manager, disk } = await host();
	let resume, started;
	const pending = new Promise(resolve => { resume = resolve; });
	const entered = new Promise(resolve => { started = resolve; });
	manager.enablePlugin = async id => { started(); await pending; manager.enabledPlugins.add(id); };
	const first = p.setAssignment("a", "both");
	await entered;
	const last = p.setAssignment("a", "disabled");
	resume();
	await Promise.all([first, last]);
	assert.equal(manager.enabledPlugins.has("a"), false);
	assert.equal(disk.data.assignments.a, "disabled");
});

test("unrelated synced changes survive a local edit even before the external event", async () => {
	const { p, calls, disk } = await host({ extra: true });
	disk.data.assignments.a = "desktop";
	disk.data.assignments.notInstalled = "mobile";
	await p.setAssignment("b", "both");
	assert.deepEqual(disk.data.assignments, { a: "desktop", b: "both", notInstalled: "mobile" });
	assert.deepEqual(calls, ["+a", "+b"]);
	disk.data.assignments.a = "mobile";
	await p.onExternalSettingsChange();
	assert.deepEqual(calls, ["+a", "+b", "-a"]);
});

test("editing B does not override a manual toggle of A", async () => {
	const { p, manager, calls } = await host({ extra: true, enabled: ["a"] });
	manager.enabledPlugins.delete("a");
	await p.setAssignment("b", "both");
	assert.deepEqual(calls, ["+b"]);
	await p.applyDeviceState();
	assert.deepEqual(calls, ["+b", "+a"]);
});

test("profiles inherit and device name stays local", async () => {
	const { p, disk, calls } = await host({ device: "phone" });
	await p.setRule("a", "tablet", "on");
	await p.setRule("a", "phone", "on");
	await p.setDeviceName("Pixel");
	assert.equal(disk.name, "Pixel");
	assert.equal(JSON.stringify(disk.data).includes("Pixel"), false);
	await p.setRule("a", "device:Pixel", "off");
	await p.setRule("a", "device:Pixel", "inherit");
	await p.setRule("a", "phone", "inherit");
	assert.deepEqual(calls, ["+a", "-a", "+a", "-a"]);
	const tablet = await host({ device: "tablet", data: disk.data });
	assert.deepEqual(tablet.calls, ["+a"]);
});

test("phone and named overrides cannot force a desktop plugin to load on mobile", async () => {
	const data = { assignments: { a: "both" }, overrides: { phone: { a: true }, "device:Test": { a: true } } };
	const { calls } = await host({ name: "Test", device: "phone", desktopOnly: true, data });
	assert.deepEqual(calls, []);
});

test("delayed enable, cancellation, manual apply, unload and already enabled plugins", async () => {
	const data = { assignments: { a: "both" }, delays: { a: 10 } };
	const h = await host({ data });
	assert.deepEqual(h.calls, []);
	await h.fire(10000);
	assert.deepEqual(h.calls, ["+a"]);
	const cancelled = await host({ data });
	await cancelled.p.setAssignment("a", "disabled");
	assert.equal(cancelled.timers.size, 0);
	const manual = await host({ data });
	await manual.p.applyDeviceState();
	assert.deepEqual(manual.calls, ["+a"]);
	assert.equal(manual.timers.size, 0);
	const unloaded = await host({ data });
	unloaded.p.onunload();
	assert.equal(unloaded.timers.size, 0);
	const active = await host({ data, enabled: ["a"] });
	assert.equal(active.timers.size, 0);
	assert.deepEqual(active.calls, []);
});

test("bad or newer settings never overwrite user data", async () => {
	for (const data of [{ version: 5 }, { assignments: [] }]) {
		const { p, writes, calls, errors } = await host({ data });
		await p.setAssignment("a", "desktop");
		assert.ok(errors.length);
		assert.deepEqual(writes, []);
		assert.deepEqual(calls, []);
	}
});

test("mobile save error rolls back the selector and permits retry", async () => {
	const { p, document, change, calls, notices } = await host({ device: "phone" });
	p.tab.display();
	const input = () => document.querySelector(".dps-mode-select");
	const original = p.saveData;
	p.saveData = async () => { throw new Error("Write failed"); };
	await change(input(), "both");
	assert.deepEqual(calls, []);
	assert.equal(input().value, "disabled");
	assert.equal(Boolean(input().disabled), false);
	assert.ok(notices.includes(p.text.failed));
	p.saveData = original;
	await change(input(), "both");
	assert.deepEqual(calls, ["+a"]);
});

test("mobile and desktop UI block incompatible modes", async () => {
	for (const device of ["phone", "desktop"]) {
		const { p, document } = await host({ device, desktopOnly: true });
		p.tab.display();
		for (const mode of ["both", "mobile", "disabled", "desktop"]) {
			const control = document.querySelector('tbody [value="' + mode + '"]');
			assert.equal(Boolean(control.disabled), mode === "both" || mode === "mobile");
		}
	}
});

test("table filters, localization, full-cell click and scroll retention", async () => {
	const { p, document, manager, change, calls } = await host({ extra: true, language: "ru" });
	p.tab.display();
	const wrapper = document.querySelector(".dps-table-wrapper");
	wrapper.scrollTop = 73;
	document.querySelector(".dps-clickable").click();
	await p.queue;
	assert.deepEqual(calls, ["+a"]);
	assert.equal(wrapper.scrollTop, 73);
	assert.equal(p.text.both, "Везде");
	const filters = document.querySelectorAll(".dps-filters select");
	await change(filters[1], "both");
	assert.equal(document.querySelectorAll("tbody tr").length, 1);
	manager.enabledPlugins.delete("a");
	await change(filters[2], "mismatch");
	assert.equal(document.querySelector("tbody .dps-plugin-name").textContent, "Alpha");
	await p.applyDeviceState();
	assert.equal(document.querySelectorAll("tbody tr").length, 0);
});

test("editing another profile preserves a pending delay on this desktop", async () => {
	const { p, calls, fire } = await host({ data: { assignments: { a: "both" }, delays: { a: 10 } } });
	await p.setRule("a", "phone", "off");
	await p.setAssignment("a", "desktop");
	assert.deepEqual(calls, []);
	await fire(10000);
	assert.deepEqual(calls, ["+a"]);
});

test("a missing settings file mid-session never replaces the cached table", async () => {
	const { p, disk, writes, calls, notices } = await host({ data: { assignments: { a: "disabled" } } });
	disk.data = null;
	await p.setAssignment("a", "both");
	assert.deepEqual(writes, []);
	assert.deepEqual(calls, []);
	assert.equal(p.settings.assignments.a, "disabled");
	assert.ok(notices.includes(p.text.failed));
});

test("a failed plugin does not prevent other switches or report success", async () => {
	const { p, manager, disk, calls, notices } = await host({ extra: true });
	disk.data.assignments = { a: "both", b: "both" };
	const enable = manager.enablePlugin.bind(manager);
	manager.enablePlugin = id => id === "a" ? false : enable(id);
	await p.applyDeviceState();
	assert.deepEqual(calls, ["+b"]);
	assert.ok(notices.some(message => message.includes("Alpha")));
	manager.enablePlugin = enable;
	await p.applyDeviceState();
	assert.deepEqual(calls, ["+b", "+a"]);
});

test("a delay change reschedules pending activation and invalid values are rejected", async () => {
	const { p, disk, timers, notices, calls, fire } = await host({ data: { assignments: { a: "both" }, delays: { a: 10 } } });
	await p.setDelay("a", 30);
	await p.setDelay("a", 301);
	assert.equal(disk.data.delays.a, 30);
	assert.ok(notices.includes(p.text.invalid));
	assert.equal(timers.size, 1);
	await fire(30000);
	assert.deepEqual(calls, ["+a"]);
});

test("Obsidian 1.13 can index the tab and render its controls in a popout window", async () => {
	const { p, document, change, calls } = await host({ device: "phone" });
	const popout = await host();
	const row = popout.document.body.createDiv();
	assert.equal(Object.hasOwn(Object.getPrototypeOf(p.tab), "update"), false);
	const [definition] = p.tab.getSettingDefinitions();
	assert.equal(definition.name, p.text.table);
	assert.ok(definition.aliases.includes(p.text.timing));
	assert.equal(document.body.children.length, 0);
	const teardown = definition.render({ settingEl: row });
	assert.equal(row.querySelector("svg").ownerDocument, popout.document);
	await change(row.querySelector(".dps-mode-select"), "both");
	assert.deepEqual(calls, ["+a"]);
	await p.setDeviceName("Pocket");
	assert.ok(row.textContent.includes("Pocket"));
	assert.equal(document.body.children.length, 0);
	assert.equal(row.querySelectorAll("table").length, 1);
	teardown();
	await p.setDeviceName("After closing");
	assert.equal(row.textContent.includes("After closing"), false);
});

test("Obsidian before 1.8.7 reads and writes the local name and uses the browser language", async () => {
	const { p, disk, local, errors } = await host({ legacyApp: true, name: "Old phone", language: "de-DE" });
	assert.equal(p.deviceName, "Old phone");
	assert.equal(p.text.both, "Beide");
	await p.setDeviceName("Pocket");
	assert.equal(p.deviceName, "Pocket");
	assert.equal(local.get("device-plugin-switcher:device:Mock vault"), "Pocket");
	assert.equal(disk.name, "Old phone");
	assert.deepEqual(errors, []);
});

test("shared table heading is localized and the legacy fallback still renders", async () => {
	for (const language of ["en", "ru", "de"]) {
		const { p, document } = await host({ language });
		assert.doesNotMatch(p.tab.getSettingDefinitions()[0].name, /settings/i);
		p.tab.display();
		await p.setDeviceName("Laptop");
		assert.equal(document.querySelector(".setting-item-heading").textContent, p.text.table);
		assert.equal(document.querySelectorAll("table").length, 1);
		assert.ok(document.body.textContent.includes("Laptop"));
	}
});
