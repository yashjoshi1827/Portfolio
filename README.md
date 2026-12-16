# Yash Joshi · Engineering Studio

A public ECE portfolio with eight engineering dossiers and a native Android companion. Google sign-in unlocks private journals, notes, goals, files, habit tracking and a PDF reading gallery for the owner. The public academic summary is current through Semester IV (June 2026).

## Website

Use Node 22+. Install with npm ci. Use npm run dev for a static viewer preview, npm run build to verify assets, and npm run check for repository tests. Deploy the full repository to Vercel for the API. See DRIVE_SETUP.md to enable owner sign-in, connect storage and pair a phone. Without Drive configuration the public static profile and projects remain available.

## Android

Install the signed APK from the footer to open Habits first. Pair through Workspace → Setup & export → Connect Android. The owner tools use the same Drive data and revision as the website. The native dashboard checks daily and weekly habits. The app includes a PDF reader and a copy of the private workspace interface. A network connection is needed for owner access and sync.

Run npm ci and npm run build before building with Android SDK 35. The Gradle pre-build step copies the shared web assets into the APK. Keep the same signing key for future updates.

## Daily 3.4

Select your name in an owner session to edit the public profile and replace the photo. Files & gallery offers individual publication and withdrawal controls for supported video, image and document formats. View as visitor loads the public feed without opening private storage. Use a separate signed-out browser to check access controls.

Setup & export lists Drive shortcuts and phone pairing controls. Pair once with a ten-minute code. Android stores the persistent credential using Android Keystore and requests a new fifteen-minute session while in use. Revoke phones from the owner browser. Google Drive authorization and the browser sign-in remain separate. Read the release guide for test steps and domain changes.

Projects, subjects, units, study folders and software topics share the same ordered collection model. Open a project's journal from its workspace row. New project listings stay private until the owner selects the public portfolio checkbox. Deleting a project is reversible. It hides linked public entries and stops linked habits without erasing old check-ins. Restoring a project can restore published entries and leaves stopped habits in history. Use Edit on a unit to move it between subjects. Use Organize sections in the writing notebook to reorder or rename its categories.
