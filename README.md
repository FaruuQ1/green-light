# Green Light

Green Light is an Atlassian Forge app for Jira and Confluence. It checks whether the records for a clinical trial site agree with each other, shows every mismatch with its owner and due date, and leaves the final decision to a named human.

It helps the people who prepare a trial site for use, because their records live in more than one place and small disagreements are easy to miss. Green Light puts the disagreements in one board, shows the exact records behind each one, and records who made the final call.

The demo uses fake seeded data for three example sites. No patient data is used. Names in the demo records are fake.

## What it does

1. The sites board ranks each site as blocked, at risk, or ready for human decision, with a clear advisory score that shows how the ranking was reached.
2. The evidence view shows the exact conflicting records behind every blocker and warning.
3. The protocol amendment simulator shows which checks become new or changed before any record changes.
4. The readiness pack carries a fingerprint. If a linked record changes, the pack is marked stale so nobody relies on old evidence.
5. A named person records the human decision in the app, and the app keeps the audit history.
6. A changed Jira record can change the board and mark a pack stale, so the board follows the real records.
7. The Rovo agent answers questions about a site only after calling one of its read only tools, so its answers come from the records and not from a guess.
8. The Teamwork Graph connector indexes site and blocker records so they can be found through search.

Green Light is an advisory readiness check. It does not approve a site and it does not decide who can enrol. A named human always makes that decision.

## How it is built

1. `manifest.yml` declares the Forge app, its Jira and Confluence pages, its Rovo agent, and its connector.
2. `src/index.js` is the backend entry point that Forge runs.
3. `src/core` holds the readiness rules, the example data, and the record checks.
4. `src/services` holds the code that talks to Atlassian services.
5. `src/frontend` holds the pages that people see inside Jira and Confluence.
6. `test` holds the automated tests for the rules.
7. `docs` holds the privacy notes and the production distribution notes.
8. `screenshots` holds the screenshot notes for the submission gallery.

## Run the tests

You need Node.js installed on your machine. Then run these commands from the repository folder.

```bash
npm install
npm test
npm run lint
npm run build
```

## Deploy your own copy

You need an Atlassian site with Jira, and Confluence for the Confluence page, plus the Forge CLI. The commands below register your own copy of the app, check it, deploy it to the development environment, and install it on your site. Replace the site address with your own Atlassian site address before you run the install commands.

```bash
npm install -g @forge/cli
forge login
forge register "Green Light"
forge lint
forge deploy -e development
forge install -e development --site your-site.atlassian.net --product Jira
forge install -e development --site your-site.atlassian.net --product Confluence
```

The manifest in this repository carries a placeholder app id. The register command creates your own app record and writes your real app id into the manifest. Do not commit a sharing link signature, an installation link signature, an API token, or a registered app id file to a public repository.

A GitHub Actions workflow is included for deployment. It reads the Forge email and the Forge API token from repository secrets. Secret values are never stored in this repository.

## Proof and status

The repository holds the full Forge app source, the manifest, the tests, the privacy notes, and the MIT licence file. The app is built around fake seeded data for the demo, so the board, the evidence view, and the stale pack behaviour can be shown without touching real trial records. There are no screenshot image files in the screenshots folder yet, only a notes file, so this README does not show gallery images.

## Honest limits

Green Light can only check the records it can read in Jira and Confluence. If a record was never entered, or was entered in a place the app does not read, the board cannot know about it. The score is advisory and the final decision stays with a named human, because site readiness is a judgement call and not a calculation.

## Privacy

The privacy notes are in the `docs` folder. Support email: hello@faruqautomate.com.ng

## Author

Built by Faruq Hassan. Portfolio: https://www.faruqautomate.com.ng

## Licence

This project is released under the MIT licence. See the `LICENSE` file in this repository for the full terms.
