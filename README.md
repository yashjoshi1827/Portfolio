# Yash Joshi · Engineering Studio

A public ECE portfolio with an interactive homepage instrument, eight engineering dossiers and a native Android companion. Google sign-in unlocks private journals, notes, goals, files, habit tracking and a PDF reading gallery for the owner. The public academic summary is current through Semester IV (June 2026).

## Website

Use Node 22+. Install with npm ci. Use npm run dev for a static viewer preview, npm run build to verify assets, and npm run check for repository tests. Deploy the full repository to Vercel for the API. See DRIVE_SETUP.md to enable owner sign-in, connect storage and pair a phone. Without Drive configuration the public static profile, simulations and projects remain available.

## Android

Install Engineering-Studio.apk on Android 8 or later. This signed development build includes native project dossiers, skills, results, a 24-model canvas lab, workspace editing, PDF upload, reading progress and a native multipage PDF reader. The advanced tracker and motion examples reuse the deployed website inside the app. Native portfolio and models work without an account. Open Connect to configure the website origin.

To build an APK you can update under your own signing identity, open the android directory in Android Studio, select JDK 17, Android SDK 35 and Gradle 8.9, then Build → Generate Signed App Bundle / APK. Keep your release keystore for future updates. Uninstall the development version before installing a differently signed build. To regenerate native bundled data after changing the website's academic, project or model data, run node scripts/android-assets.mjs from the repository root.
