# Personal Workspace

The public homepage belongs to the site owner. Approved Google accounts have separate workspaces. Visitors need a 12-hour link to view another person's shared work.

## Deployment and access

1. Use the existing Vercel project for this repository. Keep its Google OAuth client, Drive state and session secret. See [Drive setup](DRIVE_SETUP.md) for the first connection. Set `PORTFOLIO_ORIGIN` to the canonical HTTPS site origin and register `/api/portfolio?action=callback` on that origin in Google Cloud. Enable Drive API, openid, email, drive.appdata and drive.file. In Google testing mode, add each test account to the audience.
2. Connect Neon to this Vercel project and set the server-side secret `DATABASE_URL`. The Neon role needs to create and use the login, authentication and throttling tables. These are created automatically on first use with the existing sign-in database. Do not put the connection string in the static site. Isolate preview credentials, database and Drive data from production. OAuth redirects go to the configured origin.
3. Deploy the whole repository. Leave the existing Drive state ID in place. A new session secret invalidates encrypted grants and viewer links. Reconnect Google accounts if rotating secrets.
4. Sign in as the owner and open **Workspace → Projects → Personal Workspace WEBAPP**. This private panel shows real names supplied by applicants, verified Google emails, current display names and decisions. Review each account. Once approved, members verify with Google, create their login ID and password, sign in, and connect their own Drive. Previously approved members should choose **Continue with Google** once after upgrading to set up their login. Save any open edits before deploying.
5. In **Workspace → Projects**, use **Show this project in viewer mode** or **Edit sharing**. The homepage and Projects refresh after sync. Files and journal snapshots have separate controls. In **Workspace → Notes**, open a unit and submit the upload for review. The owner can inspect, approve or decline submissions in the private panel. Use **Verify & share** for owner uploads. Replaced files need a new review. Withdraw a shared note to remove access.
6. In **Profile & sharing**, save edits, generate a 12-hour link and copy it. Anyone with the URL can open it until the deadline. Files already downloaded cannot be recalled. The owner's original homepage stays public. Other users' pages show the owner's current display name at the top.

### Account controls

The owner keeps using **Continue with Google**. Members use a login ID (4–32 characters, case insensitive) and a password (15–256 characters). Google verification allows 15 minutes to register or reset a password. It cannot open an existing member workspace by itself. A password session lasts 12 hours. The verified Google recovery flow displays the member’s ID and lets them choose a new password.

Open **Workspace → Personal Workspace WEBAPP** or go directly to `/#workspace/register` as the owner. Pause and discontinue both block access until reactivation. Paused is for a temporary hold. Discontinued keeps the registration as inactive. Neither status renews automatically. Old sessions and viewer links stop working and stay revoked on reactivation. **Require password reset** closes all member sessions and clears the saved password hash. The member must verify with Google and set a new password. **Delete** removes the sign-in, stored Drive connection, register entry and review history. It leaves files in the member’s own Drive. Returning members need approval again. If cleanup stops, choose **Retry deletion**.

### Google sign-in and Drive access

If Google shows **403 access_denied** and says that only approved testers can use the app, open [Audience](https://console.cloud.google.com/auth/audience) in the original Google Cloud project. Match the web client ID to `GOOGLE_CLIENT_ID`. Under **Test users → Add users**, save the exact Google address used for Drive and retry with that account. Approval in the workspace is a separate step. An email-only sign-in can succeed before Google blocks a Drive connection.

While External is in Testing, Drive authorizations can expire after seven days. Reconnect the same account to keep the existing workspace. For a public launch, review [Google's audience requirements](https://support.google.com/cloud/answer/15549945), change the original project's publishing status through **Audience → Publish app** and complete any verification Google requests. Keep the owner approval step in the dashboard.

### Email payment requests from the owner's Gmail

1. Sign in as `yashjoshi1827@gmail.com`. Use a separate [Personal mode project](https://console.cloud.google.com/auth/overview/personal) for the owner-only sender. Only its creator can authorize the sender. Select **Web application**. Leave the member sign-in project, Drive credentials and session secret unchanged.
2. Register this exact **Authorized redirect URI** for the sender client. If deploying to a different domain, replace the origin with the exact `PORTFOLIO_ORIGIN` value without a trailing slash.

   ```text
   https://yashjoshiportfolio-zeta.vercel.app/api/portfolio?action=gmail-callback
   ```

3. Copy the new client ID and secret securely when the dialog appears. Enable the [Gmail API](https://console.cloud.google.com/apis/library/gmail.googleapis.com) in this new project. The sender requests verified identity and `gmail.send`. It cannot read the inbox. Members only authorize identity and Drive access.
4. In the Personal Workspace Vercel project's **Production** environment, set `GMAIL_CLIENT_ID` as **Config** and `GMAIL_CLIENT_SECRET` as **Secret**. Deploy the update. The payment feature no longer uses `RESEND_API_KEY` or `PAYMENT_FROM_EMAIL`. Never enter a Gmail password or commit credential files.
5. Sign in as owner and open **Personal Workspace WEBAPP → Payment emails → Connect Gmail** at `/#workspace/register`. Confirm the sending permission. Connecting sends no email. An encrypted refresh token is kept in the owner's private Drive register. **Disconnect** removes this connection from the register. To revoke access at Google too, visit [Google Account connections](https://myaccount.google.com/connections).
6. Choose **Email payment request** beside a registered member. Review the recipient, amount in rupees, due date and HTTPS payment link, then confirm. Identical requests are held for 24 hours. If delivery is uncertain, check Gmail **Sent** before trying again. Confirm actual payments with your payment provider. Access changes remain manual.

### Projects and daily tasks

Open **Projects** and choose or create a project. Each has reports, video and written journals, schematics and PCB designs, code, simulation results and other files. Older files appear by type. Use **Edit details** to choose a different section. Add a separate file for each revision. Marking a report submitted only changes its private status. Record a clip with camera permission or upload one in Video journal. Written entries use the existing project journal and publication snapshots.

New files are private. Choose **Share with viewers** and confirm the public caption to include a supported file in the gallery. Listing the project also displays shared files on its viewer page. To withdraw a file, select **Make private** and wait for Drive sync. Native CAD formats and archives are private downloads. Add a PDF or image to share a preview. Project entry text, revision labels and submission status remain private.

In **Productivity → Habits**, add a task, mark it done, edit it or remove it. An unfinished task carries forward without creating copies. It counts once on each day it is due, and earns completion credit only on the day it is checked. The overall meter includes active habits and tasks. The seven-day chart uses daily habits and tasks. The eight-week history counts weekly habits once a week.

### Storage

Neon holds only authentication data, including the Google identifier, verified email, last login, encrypted Drive credential, login ID, salted scrypt password hash, session generation and temporary keyed attempt counters. Each user's Drive holds the workspace, notes and uploads. The owner's private Drive app data holds the account register, latest payment request summary and note decisions. The register is excluded from viewer responses. Member edits stay in tab memory until Drive sync completes. Keep the tab open until saved. The owner keeps the existing local offline copy. The existing Android companion remains owner-only.

### Verification before launch

Use a separate test deployment with the corresponding OAuth callback. Check that a pending account cannot enter the workspace, a second approved account starts empty, and a visitor can open only shared items in an incognito window. Rename a shared project and change the owner's display name, then check the same link again. Withdraw a note and try both its direct URL and the Notes tab. The automated suite uses simulated Drive, OAuth and Neon transport with local PostgreSQL. It checks the exact 12-hour boundary without waiting.

## Website

Use Node 22+. Install with npm ci. Use npm run dev for a static viewer preview, npm run build to verify assets, and npm run check for repository tests. Deploy the full repository to Vercel for the API. See DRIVE_SETUP.md to enable owner sign-in, connect storage and pair a phone. Without Drive configuration the public static profile and projects remain available.

## Android

Install the signed APK from the footer to open Habits first. Pair through Workspace → Setup & export → Connect Android. The owner tools use the same Drive data and revision as the website. The native dashboard checks daily and weekly habits. The app includes a PDF reader and a copy of the private workspace interface. A network connection is needed for owner access and sync.

Run npm ci and npm run build before building with Android SDK 35. The Gradle pre-build step copies the shared web assets into the APK. Keep the same signing key for future updates.

## Daily 3.4

Select your name in an owner session to edit the public profile and replace the photo. Files & gallery offers individual publication and withdrawal controls for supported video, image and document formats. View as visitor loads the public feed without opening private storage. Use a separate signed-out browser to check access controls.

Setup & export lists Drive shortcuts and phone pairing controls. Pair once with a ten-minute code. Android stores the persistent credential using Android Keystore and requests a new fifteen-minute session while in use. Revoke phones from the owner browser. Google Drive authorization and the browser sign-in remain separate. Read the release guide for test steps and domain changes.

Projects, subjects, units, study folders and software topics share the same ordered collection model. Open a project's journal from its workspace row. New project listings stay private until their creator selects viewer sharing. Deleting a project is reversible. It hides linked public entries and stops linked habits without erasing old check-ins. Restoring a project can restore published entries and leaves stopped habits in history. Use Edit on a unit to move it between subjects. Use Organize sections in the writing notebook to reorder or rename its categories.
