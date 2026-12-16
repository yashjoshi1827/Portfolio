# Portfolio Studio 3.3

## Reconnect an existing workspace

1. Publish the update to the existing project and wait for its production deployment. Keep the existing Drive state ID, OAuth client, session secret and portfolio origin.
2. In a browser, visit https://yashjoshiportfolio-zeta.vercel.app/#workspace/settings and sign in as the owner. Use **Reconnect Drive** or **Connect Drive folders** and grant both requested Drive permissions. Start a fresh flow each time. Do not share the address bar or reuse an old callback link.
3. The callback verifies the Google owner, existing private state file and fresh offline access. A working original connection stays in place. If the old server credential cannot access that file, the current browser gets temporary recovery access. Keep this tab open.
4. Only if **Finish reconnecting** appears, choose **Copy protected value** and set the sensitive Production variable `DRIVE_RECONNECT` on the existing Vercel project. Redeploy the latest commit. Keep the value private. It is encrypted for this OAuth client, state ID and session secret. Changing those values requires reconnecting. Never paste a Google token into the repo, a website form or a chat.
5. Refresh Setup & export. Confirm **Connected**, use **Open in Drive**, and verify an upload on your second device. The Drive folder path is **My Drive / Portfolio Studio**. The phone app uses the same server. Owner pairing may need renewal separately.

If Google refuses authorization, check that the owner is allowed to use the OAuth app and the exact authorized redirect URI is `https://yashjoshiportfolio-zeta.vercel.app/api/portfolio?action=callback`. The origin itself has no trailing slash. If the website cannot verify the existing workspace, check the old state ID, the Drive API, and the Google Cloud project. Do not create a new workspace or overwrite your original one.

## Filing rules

- Projects are grouped by project and file type.
- Notes use domain, subject and unit. Dated notes are filed by month. Reference and compiled notes have separate folders.
- Study Material uses collection and type, including papers, links and videos.
- Software uses software name, learning topic and type.
- Articles and general attachments have their own folders.

Folders are created as needed. New uploads are filed while syncing. Leave an owner view open for the first background pass, which updates the matching index in batches of five. Use **Check & arrange files** for a manual pass. Existing hidden attachments are copied, so the originals remain in private storage and additional Drive space may be used. Manually moved files outside managed folders are skipped. Habits, account data and the private workspace database stay in private storage. Folder organization never grants public sharing permission. A sync conflict stops the pass. Export local work before choosing Load latest.

## Build checks

Use Node 22 or later. Run `npm ci`, `npm run build`, then `npm run check`. OAuth, Drive and database checks use test doubles. Android packages the same front-end assets through `scripts/android-assets.mjs`. Keep Android signing keys outside the repository.
