# Green Light privacy and support

Green Light is an advisory readiness check for Jira and Confluence by Hassan Faruq.

## Data in the demo

The demo runs on a fake seeded dataset of three example sites. Names in the demo records are fake names only. There is no patient data. The board, simulator, readiness pack and Rovo tools all read the same example records, plus any Jira or Confluence records a site admin deliberately labels for Green Light sync on their own site.

## What the app stores

Green Light stores its example dataset, readiness packs, exceptions, human decisions recorded in the app, and audit history in Forge app storage on the installed site. It reads Jira issues labelled `green-light-record` and Confluence pages labelled `green-light-consent` only when a user presses sync. It creates Jira rework tasks or a real record demo issue only after a named human approves in the app. It publishes a readiness pack to Confluence only when a user presses publish.

## What the app does not do

Green Light does not record a decision by itself. A named human records every decision in the app. The Rovo agent explains and prepares evidence lists only. Recording a decision is not a Rovo or MCP tool.

## Support

Support email: hello@faruqautomate.com.ng
Owner: Hassan Faruq

## Developer Console fields to set

Parent action before submit: host this page at a public URL, then set Developer Console distribution privacy policy and terms URLs to that public page, not the dev site. Set support contact to hello@faruqautomate.com.ng. Answer personal data questions honestly: demo records use fake names only, no patient data, app storage holds packs, decisions and audit entries created by users on their own site.
