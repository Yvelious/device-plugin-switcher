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

The release workflow builds the tagged source on a read-only runner. A separate job attests and verifies the following files before publishing them.

```text
main.js
manifest.json
styles.css
```

## Verify the published release

Wait for the Release workflow to finish. If Actions is delayed, keep the original tag and wait for the job. A manual asset upload skips the provenance check.

```bash
set -e
REPO=Yvelious/device-plugin-switcher
VERSION=$(node -p "require('./manifest.json').version")
OUT=$(mktemp -d)
gh release download "$VERSION" --repo "$REPO" --dir "$OUT"
for file in main.js manifest.json styles.css; do
  gh attestation verify "$OUT/$file" --repo "$REPO" \
    --signer-workflow "$REPO/.github/workflows/release.yml" \
    --source-ref "refs/tags/$VERSION" --source-digest "$(git rev-parse "$VERSION^{commit}")"
done
```

On the Obsidian Community management page, use **Check for new releases** and confirm the review refers to the current tag. Test the tab in both a popout window on 1.13+ and an older supported client.

## Submit to Obsidian Community directory

1. Go to https://community.obsidian.md
2. Sign in with your Obsidian account.
3. Link GitHub.
4. Go to **Plugins → New plugin**.
5. Submit the public GitHub repository URL.
6. Address automated review feedback if any.
