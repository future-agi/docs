A4 and walk runs of the earlier post-crash attempt (2026-10-21 04:17-05:14), against the same dist
(/Volumes/nikm4/omega-launch/tmp/docs-release/dist, built 02:39-03:01 from HEAD's rendered content).

a4-<engine>.log, a4-<engine>-rerun.log   04:17-04:37, A4 with a 2 s wait: Firefox 13 and WebKit 2 pages
                                         "Send made 0 requests"; Chromium clean.
a4-<engine>-v2.log                       04:45-05:03, 10 s wait plus the base-field read-back: Firefox and
                                         WebKit each 1 page whose Send went to the default base
                                         (api.futureagi.com, aborted by newPage); Chromium clean.
basereset-webkit.log                     05:05 probe of that race: populateDrawer set the base at 522 ms,
                                         the fill ran at 550 ms and focus moved to Send 50 ms after open.
a4-<engine>-v3.log                       05:09-05:14, with f15a210a's wait for focus on Send (file saved
                                         05:04:54): all three engines ok, 244 checks, Send on 87 pages.
walk-0427.log                            04:27 walk (walk.mjs of ae948e78): 288 views, 1 timing failure
                                         (chromium 390 light createscenario click timeout).
