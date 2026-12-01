# Deploy the engineering portfolio

The source for this portfolio lives in [yashjoshi1827/Portfolio](https://github.com/yashjoshi1827/Portfolio). The website, ECE habit tracker and Motion Lab run with the files in this repository. Supabase is optional for the private owner workspace.

## First Vercel deployment

1. Open [New Project](https://vercel.com/new) and import the GitHub repository above.
2. Keep the root at the repository root and select the **Other** framework preset. The included `vercel.json` installs dependencies with `npm ci --include=dev`, builds with `npm run build` and serves `dist`.
3. Deploy the `main` branch. Open the production URL assigned by Vercel when the deployment shows **Ready**.

## Future updates

Open the repository on GitHub, press the period key to open the web editor, and change the desired files. Review the changes in Source Control, stage them with the plus sign and choose **Commit & Push** on `main`. Vercel builds the connected production branch automatically. Review the new commit in **Deployments**.

For local development with Node.js 22 or later, run `npm ci`, `npm run build`, `npm run check` and `npm run dev`.

## Check the published site

Open the homepage, then **Daily tools**. Check a routine, refresh and verify the saved check-in. Undo the test by clicking the same routine. In **Motion Lab**, run one example and stop it. From **Projects**, open a project and choose **Prepare Notebook brief**.

The tracker stores progress separately for each browser and website address. To move existing progress, export a backup in **Daily tools → Settings** on the old address and restore it on the new address. See [cloud setup](CLOUD_SETUP.md) to connect the private workspace.
