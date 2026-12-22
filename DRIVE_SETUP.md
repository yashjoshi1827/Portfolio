# Connect the owner's Google Drive

Personal Workspace opens in viewer mode until configured. Projects, skills and results ship with the code. This guide covers the existing owner account. For additional accounts and the Neon configuration, follow [Deployment and access](README.md#deployment-and-access). Users store their work in their own Google Drive. The website and Android use the same Vercel API. Only explicitly published snapshots and PDFs enter the public feed. Leave the full marksheet private.

1. Import the repository in Vercel. Use its root directory and the included build configuration. Note the final HTTPS origin. Deploy the **whole repository** so the api folder is included.
2. In Google Cloud Console, create a project, enable the Google Drive API, and create a Google Auth Platform Web application client. Set the audience, and add yashjoshi1827@gmail.com as a test user when in testing. Request openid, email and https://www.googleapis.com/auth/drive.appdata. Register both redirect URIs exactly:
   - http://localhost:4718/oauth
   - https://yashjoshiportfolio-zeta.vercel.app/api/portfolio?action=callback
3. In a PowerShell window at the repository root, use Node 22 or later and run these lines. Enter your own client values locally.

       $env:GOOGLE_CLIENT_ID = Read-Host 'Google Web client ID'
       $env:GOOGLE_CLIENT_SECRET = Read-Host 'Google Web client secret'
       node scripts/connect-drive.mjs

4. Open the authorization URL printed in that terminal. Sign in as yashjoshi1827@gmail.com and approve access. The helper creates or reuses a Drive state file and writes a git-ignored .env.drive.local file. Copy its five variables into Vercel Project Settings → Environment Variables for Production. Add PORTFOLIO_ORIGIN with the HTTPS origin and no trailing slash. Redeploy. Keep the secret values out of GitHub, chat and Android. Google testing-mode refresh tokens can expire; repeat authorization if Google revokes access. Reuse the same Google project and state file to retain your data.
5. Open the site, choose Sign in, and sign in. Public visitors can browse projects and read published documents. The owner can edit private content, publish or withdraw a document, and sign out. To migrate from the previous release, first keep a full exported backup, then use Workspace → Setup & export → Import backup if needed. When both stores have content, export the local copy before choosing which state to keep.
6. For Android 3.4 choose Setup & export → Connect Android in a signed-in browser. Paste the one-time code in Devices & sync within ten minutes. The phone uses Android Keystore and renews its short access automatically. Manage phones revokes pairings, with a maximum of fifteen minutes of remaining access.
7. In Projects or Articles, choose Add PDF. Choose the collection, save privately, and set reading progress. Publish PDF makes the document readable by public viewers. Save a private copy unless you have permission to share the paper.

New edits on the web sync while open and online. Other active sessions poll for changes. Android refreshes on resume and periodically while active. Conflicting revisions are rejected; export local work before loading a newer version. Android owner editing requires connectivity. The static site and native offline portfolio are shipped as code. Drive stores changing content. Sites with prior Supabase deployment history should unset PUBLIC_SUPABASE_URL and PUBLIC_SUPABASE_KEY for this Drive configuration.

## Visible folders

In the existing Google Cloud project, enable the drive.file scope for the OAuth client, in addition to drive.appdata. Use the current production callback. In a browser, sign in as owner and open Workspace → Setup & export → Connect Drive folders. Approve access for the same account. Choose Organize existing files to copy earlier attachments into My Drive / Portfolio Studio. The manifest and encrypted grant stay in app data. Changing SESSION_SECRET requires reconnecting folders. The app only organizes files it uploads. Removing a visible file from Drive can make it unavailable to other devices.
