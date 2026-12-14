# Green Light production deploy, distribution sharing, clean install link

Status 14 Dec 2026: development deploy green, installed Jira and Confluence
at your-site.atlassian.net. Production deploy, sharing, judge
installation link and clean site install test not done yet. This file is
the exact route. Codegeist submission needs an installation link judges
can use, with instructions. Deadline 22 Dec 2026, 9:00 PM WAT.

## Plain version

Judges cannot install the development version from a link. The link route
is: deploy production, turn on Sharing in the Developer Console, copy the
installation link, test that link on a clean site, then put the link and
install instructions in Devpost.

There is no Forge CLI command that sets distribution status or generates
the link. Checked Forge CLI 16.1.0 help: deploy, install, console and
version commands exist, no distribution command. The workflow does the
production deploy and prints these console steps in the run summary. The
Sharing switch and link copy are browser steps in the Developer Console,
signed in as the app owner.

## Step 1, production deploy from GitHub Actions

Upload the current green-light-source.zip and
.github/workflows/forge-deploy.yml to FaruuQ1/green-light-codegeist first.
Actions uses the repo workflow definition, so the zip alone does not add
the new inputs.

Run Forge deploy with:

- environment: production
- install_on_site: false for the sharing deploy, so the working
  development install on faruqgreenlight stays untouched. The clean site
  link test in step 3 is the production smoke test.
- install_demo_site: false. Demo site proof is development only, the
  workflow stops the run if both are picked.
- site and install_confluence only matter when install_on_site is true.

What the run does: tests, lint, build, licensing guard, Forge lint,
forge deploy -e production, list production installations, then a run
summary with the console steps below and the Developer Console link from
forge console when the CLI prints it.

Production title has no DEVELOPMENT suffix. Development and staging
deployments get a time to live from 1 Feb 2027, production does not, so
production is also what keeps the judge link alive through judging.

## Step 2, turn on Sharing and copy the link, Developer Console

1. Open the Developer Console, choose Green Light.
2. Select Distribution in the left menu.
3. Under Distribution controls, select Edit.
4. Select Sharing. Not Sharing within organization, judges are outside
   Faruq organization and that setting blocks them even with the link.
   Not sharing means contributors only, judges cannot install at all.
5. Fill in the app details, select Save changes.
6. Select which Atlassian apps the user installs onto. Green Light
   manifest: Jira required, Confluence optional, Graph connector installs
   in Jira. Select Jira and Confluence, and tell judges to install on
   both, in that order. Official docs warn selecting both means the site
   must run both, so the Devpost instructions must say a site with Jira
   and Confluence, site admin account, install Jira first then
   Confluence from the same link.
7. Copy the installation link. Keep it exact, test it before Devpost.

Anyone with the link can install a Sharing app, and the installer must
be admin of that site. Generating a new link later disables the old
link, so do not regenerate after Devpost submit unless the submitted
link is updated too. Existing installs keep working after a new link,
new installs from the old link stop.

## Step 3, clean install test, the proof that counts

Use a site where Green Light was never installed, ideally a fresh
Atlassian site, signed in as site admin, not the app owner contributor
account if possible. A contributor install does not prove judges can
install, because Not sharing already allows contributors.

1. Open the copied installation link in a private window, sign in as the
   clean site admin.
2. Check the install screen shows Green Light, no DEVELOPMENT suffix,
   and the expected scopes: storage, Jira work read and write,
   Confluence content summary, search, page and space read, Confluence
   content write, Teamwork Graph object read, write and delete.
   Screenshot unexpected scopes and stop.
3. Install on Jira first, then Confluence, same site.
4. Open Green Light in Jira. Board must load with the three example
   sites, no resolver unavailable note. Open Evidence, run Simulate
   protocol v5, open Readiness pack.
5. Open Green Light in Confluence, same board.
6. Record pass or exact failure text, site name, date and screenshots.
   Only then put the link in Devpost.

If the link fails on the clean site, do not submit it and hope. Fix,
redeploy production, retest the same link. New production deploys update
what the link installs, permission changes need admin approval on
upgrade.

## Marketplace trap, separate app record

Official docs, two places: an app that has a license in the manifest or
has been submitted for Marketplace listing cannot be shared by
installation link. Removing the listing does not bring the link back.
The fix Atlassian gives is copy the code, create a new unlicensed app,
share that one by link.

So Green Light splits in two records:

- This app record, ari app id in manifest.yml and registered-app-id.txt:
  judge installation link record. Never add app.licensing.enabled true
  here, never submit this record for Marketplace listing. The workflow
  guard stops a deploy if licensing is switched on in this manifest.
- Separate app record for Marketplace bonus only: copy source, register
  a new app, its own manifest app id, deploy production there, enable
  Sharing there first because Marketplace submission needs sharing on,
  then submit that record for listing and use its listing or review
  ticket link for the bonus claim.

Extra Marketplace facts that bite: multi Atlassian app Forge apps,
Jira required plus Confluence optional like Green Light, can be listed
as paid apps, free listings are not supported for that model. Paid means
licensing on the separate record, and production installs of a paid app
are billed, test paid behaviour in development or staging only. Sharing
within organization cannot be listed, Marketplace needs Sharing.
Marketplace decision aim is within one week after submit, so the bonus
route needs its own early start and must never touch the judge record.

Order that protects the submission: production deploy, Sharing, link,
clean install test, Devpost submit with that link. Marketplace separate
record after the judge link is proven, or in parallel only with the
separate record, never as a reason to touch this record.

## Judge instructions to paste in Devpost, after clean test passes

Installation link: paste exact link here after step 3 passes.
You need a site with Jira and Confluence and site admin access.
Open the link, install Green Light on Jira first, then install it on
Confluence on the same site. Open Green Light from Jira apps.
The board shows three fake example trial sites, one blocked, one at
risk, one ready for human decision. Open Evidence for the exact records
that disagree, run Simulate protocol v5 in the simulator, then open the
readiness pack. Core board works without Rovo. All data is fake, no
patient data, and a named human records every decision in the app.

Add Rovo, MCP and Teamwork Graph judge steps only after each live proof
passes, with the exact clicks a judge needs on their own site.

## Sources, official

- Distribute your apps: https://developer.atlassian.com/platform/forge/distribute-your-apps/
- Promote an app to staging or production: https://developer.atlassian.com/platform/forge/staging-and-production-apps/
- List a Forge app on the Atlassian Marketplace: https://developer.atlassian.com/platform/marketplace/listing-forge-apps/
- Environments and versions: https://developer.atlassian.com/platform/forge/environments-and-versions/
- App compatibility: https://developer.atlassian.com/platform/forge/app-compatibility/
- Codegeist 2026 submission access requirement: https://codegeist2026.devpost.com/
