# Release checklist

## Before creating a GitHub release

- [ ] `manifest.json` version is `x.y.z`.
- [ ] `package.json` version matches `manifest.json`.
- [ ] `versions.json` contains the current version and `minAppVersion`.
- [ ] `README.md` explains what the plugin does and how to use it.
- [ ] `LICENSE` exists.
- [ ] `npm ci` completed.
- [ ] `npm run check` passes.
- [ ] Run `node scripts/release-notes.mjs` and review the changelog entry.
- [ ] On desktop, confirm that a disabled desktop-only plugin remains disabled after first launch.
- [ ] On phone and tablet, check shared rules, profile inheritance, and selectors after a failed save.
- [ ] Verify delayed activation, manual apply and cancellation on unload.
- [ ] Sync one rule to another device, edit a different rule there, and verify both changes survive.
- [ ] Verify the shared active list remains unchanged and that keyboard navigation and scrolling work.
- [ ] Compare the three release assets in dist/ with the manual install package.
- [ ] Confirm plugin ID does not contain `obsidian`.

## Create release

Use a tag that exactly matches `manifest.json` version:

```bash
VERSION=$(node -p "require('./manifest.json').version")
git tag "$VERSION"
git push origin "$VERSION"
```

The release workflow uploads:

```text
main.js
manifest.json
styles.css
```

## Submit to Obsidian Community directory

1. Go to https://community.obsidian.md
2. Sign in with your Obsidian account.
3. Link GitHub.
4. Go to **Plugins → New plugin**.
5. Submit the public GitHub repository URL.
6. Address automated review feedback if any.
