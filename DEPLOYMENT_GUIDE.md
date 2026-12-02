# Update the portfolio

Use PowerShell inside the existing Portfolio clone. First run git status --short and keep a copy of any uncommitted work. Extract the Studio source ZIP into the repository root. Confirm dist/ece-models.js, api/portfolio.js and android/settings.gradle exist. Run npm ci, npm run build and npm run check if Node 22+ is available.

Commit the entire repository with git add -A, git commit -m "Integrate Engineering Studio and native Android", and git push origin main. Make sure git remote -v identifies yashjoshi1827/Portfolio. The complete Android APK is in dist/downloads and is linked in the website footer.

Import the repository into your Vercel account. Use the root directory and vercel.json defaults. Configure Drive using DRIVE_SETUP.md. Test in a private browser window: Home, Projects and Articles should be readable, the workspace should ask for sign-in, and public users should have no edit controls. Sign in separately as the owner, add a private PDF, mark it Reading, and publish it only when you want visitors to see it.
