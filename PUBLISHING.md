# Publishing to the GitHub Marketplace

Step-by-step. Run the commands exactly as written.

## Before you start

Two-factor authentication must be on for your GitHub account, or Marketplace
publishing is blocked. Check at <https://github.com/settings/security>.

---

## 1. Create the repository

1. Go to <https://github.com/new>
2. Owner: **dmitchstevens304-create**
3. Repository name: **auto-thumbnail**
4. Set it to **Public** — Marketplace will not list a private repo.
5. Do **not** tick "Add a README", "Add .gitignore" or "Choose a license".
6. Click **Create repository**.

## 2. Push the code

Open Terminal, then paste these one block at a time.

Go to the project folder (change the path if you unzipped it somewhere else):

```bash
cd ~/Downloads/auto-thumbnail
```

Set it up and push:

```bash
git init
git add .
git commit -m "Auto Thumbnail Creator v1.0.0"
git branch -M main
git remote add origin https://github.com/dmitchstevens304-create/auto-thumbnail.git
git push -u origin main
```

If it asks for a password, use a personal access token, not your account
password. Create one at <https://github.com/settings/tokens>.

## 3. Check the build is green

1. Open <https://github.com/dmitchstevens304-create/auto-thumbnail/actions>
2. Wait for the **CI** run to finish.
3. All three jobs should pass. The `self-test` job actually generates thumbnails
   and attaches them to the run, so you can download and look at them.

Do not publish until CI is green.

## 4. Create the release

1. Go to <https://github.com/dmitchstevens304-create/auto-thumbnail/releases/new>
2. Click **Choose a tag**, type `v1.0.0`, then click **Create new tag: v1.0.0 on publish**.
3. Release title: `v1.0.0`
4. Description: paste this.

   ```
   First release.

   - Picks the best frame from your video automatically
   - Six bundled fonts, or bring your own
   - Generates several variants for A/B testing
   - 1280x720 by default, any size you like
   ```

5. Tick **Publish this Action to the GitHub Marketplace**.
6. Accept the GitHub Marketplace Developer Agreement if it asks.
7. Primary category: **Continuous integration**. Secondary: **Utilities**.
8. Click **Publish release**.

The listing goes live immediately at
`https://github.com/marketplace/actions/auto-thumbnail-creator`.

## 5. Create the v1 tag

So people can write `@v1` and keep getting updates:

```bash
git tag v1
git push origin v1
```

After this first time it happens automatically — the `Release` workflow moves
the `v1` tag every time you publish a new release.

---

## If the name is already taken

Marketplace names must be unique across all of GitHub. If it rejects
**Auto Thumbnail Creator**, open `action.yml` and change the first line:

```yaml
name: 'Auto Thumbnail Creator'
```

to something unused, for example:

```yaml
name: 'Video Thumbnail Autopilot'
```

Then commit, push, and create the release again:

```bash
git add action.yml
git commit -m "Rename action for Marketplace"
git push
```

Only the `name:` field has to change. The repository name can stay the same.

---

## Releasing an update later

1. Make your changes in `src/`.
2. Rebuild the bundle — this step is required, the Action runs `dist/index.js`:

   ```bash
   npm install
   npm run package
   ```

3. Commit and push:

   ```bash
   git add .
   git commit -m "Describe what changed"
   git push
   ```

4. Create a new release at
   <https://github.com/dmitchstevens304-create/auto-thumbnail/releases/new>
   with tag `v1.0.1` (or `v1.1.0` for new features), tick the Marketplace box,
   and publish.

The `v1` tag updates itself.

> If you forget `npm run package`, CI fails on the **dist/ is up to date** job.
> That check exists to catch exactly this.
