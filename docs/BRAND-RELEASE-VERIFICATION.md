# Official crest release gate

Asset transfer gate: PASS at 1b322072af9660b806d427ecbe12872099054729. Read-back SHA-256:
- PNG ea4ca16d6334240e325066487fce9234ee77484b6be91dae46329732f0e98a1f
- WebP b84faa6faff24425a6078e4b46e8d8c648a9e0724ec3d1940c9e04c59e99fc0d
- ICO 73b36316ffeccd6b142dc5fb9fdd3e1ad7c9a81980ae5aa0477f0f615d24156f

Local desktop unit test and exact source matching: PASS (1/1). Importer check and tamper rejection: PASS. Desktop packaging requires importer --check; Windows CI checks packaged resources and distinguishes splash title from main window. Browser test checks served WebP SHA-256. These hosted tests have not been run for this revision: free Actions quota not verified. A window appearing does not prove online gameplay or correct taskbar visuals. No merge, deploy or live database changes. Release acceptance remains pending full browser and real Windows verification.
