# Zectify continuation
The reviewed starting point is the SAMRUK jury release 5fe3ba8cdd238b249faa110921475868dd5a2119, recovered from the nested jury Git checkout. An outer development folder and its generated files were kept separate. The public [GitHub repository](https://github.com/DiasAzbergenov/Zectify) has its own commit history. Use the exact public commit selected in the form. The local release bundle SHA is not the submission SHA.

Read AGENTS.md, PROJECT_STATUS.md, TASKS.md and SUBMISSION_CHECKLIST.md before further work. The owner handles Telegram and approves publication and licenses. Never distribute the original working directory, private form or wallet files. Keep private API credentials out of the browser. The supplied recording uses the original demo and a closing card with real public checks. It makes no claim of an executed transaction. A subsequent live run succeeded; see [testnet evidence](docs/testnet-evidence.md). Record the new public revision in the form if it has not already been submitted.

For the public demo use the default production build. For local operator development use the separate documented development server. An explicit VITE_PUBLIC_DEMO=0 at build time only changes UI availability. It never activates a provider on the server.

Branding update: README now addresses organizations generally. Use `ZECTIFY_LIVE` and `ZECTIFY_LOCAL_REVIEW`; legacy aliases remain supported. Do not rename the stable v1 proof prefix, package or storage paths without a migration.
