# Connect personal Google Drive storage

For immediate transfer without a Google client ID, open **Setup & export → Export backup**. Upload the resulting JSON file to your private Drive, download it on your phone and choose **Import backup**. This replaces the receiving device’s personal data. The backup contains readable notes and attachments.

For connected saves:

1. Create or select your own Google Cloud project. In **APIs & Services → Library**, enable **Google Drive API**.
2. Open **Google Auth Platform**. Configure branding and contact details. For a personal Gmail account, select **External**, use the testing audience and add your own Google email to **Test users**. Under Data Access, add the Drive application-data scope `https://www.googleapis.com/auth/drive.appdata`.
3. Under **Clients**, create a **Web application**. Add your production HTTPS origin (scheme and hostname only) to **Authorized JavaScript origins**. Add `http://localhost:4173` separately for local testing. Copy the public client ID.
4. In the portfolio, open **Open workspace → Open on this device → Setup & export**. Paste the client ID and choose **Connect Google Drive**. Approve Google’s consent screen. The app keeps the access token in memory.
5. On your first device, choose **Save to Drive**. On your phone, open the same website, enter the same client ID, connect the same account and choose **Load latest save**. Save before switching devices and load before editing on the other device. Each successful save creates a new snapshot. Simultaneous device edits do not merge.
6. For daily use, install from Chrome’s **Install app** menu on Android or **Share → Add to Home Screen** in Safari on iPhone. After a successful save, edits on that device save again while the page is open and the session is authorized. After reopening or reconnecting, connect and choose Save or Load.
 
Drive holds private snapshots and attachment bytes in the app’s hidden data folder. GitHub and Vercel hold the website code. The personal workspace uses local browser storage and anyone using the same browser profile can open it. Existing Supabase accounts retain their separate workspace. Browser storage must be available for offline use.

Google references: https://developers.google.com/workspace/drive/api/guides/appdata and https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid
