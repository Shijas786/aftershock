# Third-party notices

Aftershock uses third-party open-source packages through npm. Exact versions are pinned in `package.json` and `package-lock.json`. License texts are distributed in the installed packages under `node_modules`; this notice file is not a substitute for those texts.

## Runtime libraries

- **date-fns** `2.28.0`, `2.29.1`, `2.29.2` — MIT License. Used through the aliases `date-base`, `date-candidate`, and `date-repaired` to execute real library behavior. Copyright belongs to the date-fns authors.
- **Next.js** `15.5.31` — MIT License. Copyright Vercel, Inc.
- **React** and **React DOM** `19.1.1` — MIT License. Copyright Meta Platforms, Inc. and affiliates.
- **@xyflow/react** `12.8.2` — MIT License. Copyright xyflow contributors.
- **lucide-react** `0.468.0` — ISC License. Copyright Lucide contributors.

## Development libraries

- **TypeScript** `5.7.2` — Apache License 2.0.
- **tsx** `4.23.16` — MIT License.
- **Tailwind CSS** `3.4.17` — MIT License.
- **PostCSS** `8.5.23` — MIT License.
- **Autoprefixer** `10.4.20` — MIT License.
- **@types/node**, **@types/react**, **@types/react-dom** — MIT License.

## Fixture provenance

The calendar experiment uses exact published `date-fns` package releases rather than a reimplementation. The regression replay is a local engineering experiment. Sample consumers, company-like names, workflows and business data are synthetic and authored for this project; Aftershock does not claim those organizations experienced real outages.

The scheduling SDK and tenant policies are original synthetic fixture code created for this project. They are not copied from a third-party product.

## Font provenance

The UI uses Geist Sans and Geist Mono through `next/font/google`, which downloads optimized font assets at build time rather than serving them from a runtime third-party CDN. Review Vercel's font license terms before redistribution outside this source tree.
