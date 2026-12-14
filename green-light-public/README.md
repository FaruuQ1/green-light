# Green Light

Green Light is an Atlassian Forge app for Jira and Confluence. It checks whether the records for a clinical trial site agree with each other, shows every mismatch with its owner and due date, and leaves the final decision to a named human.

The demo uses fake seeded data for three example sites. No patient data is used. Names in the demo records are fake.

## What it does

- Sites board ranking each site as blocked, at risk, or ready for human decision, with a transparent advisory score.
- Evidence view showing the exact conflicting records behind every blocker and warning.
- Protocol amendment simulator showing which checks become new or changed before any record changes.
- Readiness pack with a fingerprint. If a linked record changes, the pack is marked stale.
- Human decision recorded in the app by a named person, with audit history.
- Real Jira record loop. A changed Jira record can change the board and mark a pack stale.
- Rovo agent and five read only tools for Rovo. The agent must call a tool before answering about a site.
- Teamwork Graph connector that indexes site and blocker records for search.

Green Light is an advisory readiness check. It does not approve a site and it does not decide who can enrol.

## Screenshots

Screenshots are in the `screenshots` folder. Live screenshots from the deployed app will replace the placeholders before the final submission gallery is published.

## Run the tests

```bash
npm install
npm test
npm run lint
npm run build
```

## Deploy your own copy

You need an Atlassian site with Jira, and Confluence for the Confluence page, plus the Forge CLI.

```bash
npm install -g @forge/cli
forge login
forge register "Green Light"
forge lint
forge deploy -e development
forge install -e development --site your-site.atlassian.net --product Jira
forge install -e development --site your-site.atlassian.net --product Confluence
```

The manifest in this repository carries a placeholder app id. `forge register` creates your own app record and writes your real app id into the manifest. Do not commit a sharing or installation link signature, an API token, or a registered app id file to a public repository.

A GitHub Actions workflow is included at `.github/workflows/forge-deploy.yml`. It reads `FORGE_EMAIL` and `FORGE_API_TOKEN` from repository secrets. Secret values are never stored in this repository.

## Privacy

See `docs/privacy.md`. Support: hello@faruqautomate.com.ng

## Author

Built by Faruq Hassan. Portfolio: https://www.faruqautomate.com.ng

## Licence

MIT. See `LICENSE`.
