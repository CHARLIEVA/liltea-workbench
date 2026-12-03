# Liltea Workbench

Liltea Workbench is an unofficial macOS fork based on the T3 Code source code. It is independently maintained and has no affiliation with or endorsement from T3 Tools, Inc.

## Install on Apple Silicon

Get the DMG from [Liltea Workbench Releases](https://github.com/CHARLIEVA/liltea-workbench/releases). Move Liltea Workbench to Applications and open it once. The desktop updater checks this repository for newer releases. Use **Check for Updates** in the application menu to check immediately.

The sidebar shows prompt-cache status for active threads. Liltea Workbench uses its own bundle ID, browser profile and application data. Existing T3 Code installations need one manual installation to join this update channel.

## Release maintenance

The [release workflow](.github/workflows/fork-release.yml) checks the latest upstream stable release each hour, merges the tag into the fork, and tests the result. A signed build must pass Apple notarization, updater manifest verification, and the packaged-app smoke test before GitHub publishes it. Merge conflicts require a maintainer to resolve the affected changes and run the workflow again.

Run the workflow manually with **publish** off to build and test without publishing. Signed releases use the repository's `MACOS_CSC_LINK`, `MACOS_CSC_KEY_PASSWORD`, `MACOS_APPLE_ID`, and `MACOS_APP_SPECIFIC_PASSWORD` secrets and the `MACOS_APPLE_TEAM_ID` variable. Scheduling is enabled with `MACOS_AUTO_RELEASE=true` after these are configured.

T3 Code source is provided under the [MIT License](LICENSE). See the [upstream repository](https://github.com/pingdotgg/t3code) and its [trademark policy](TRADEMARK.md).
