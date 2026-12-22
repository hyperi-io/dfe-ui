# Changelog

Rendered by CI and committed back at the end of a release -- do not edit by
hand. Release notes also appear on the GitHub Releases page, one per tag.

## [1.7.49](https://github.com/hyperi-io/dfe-ui/compare/v1.7.48...v1.7.49) (2026-12-22)

### What's Changed
* fix: fix hunt executions by @kbrandt-hs in https://github.com/hyperi-io/dfe-ui/pull/826
* fix(hunts): match tests to cards and faded text by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/828
* fix(ci): grant id-token write for release signing by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/827
* fix(ci): read dfe-engine with an App token in the dev smoke by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/831
* fix(security): take tar to 8.0.5 for two advisories by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/829
* fix(ci): read private sibling repos with the CI tools App by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/833
* fix(smoke): drop the engine verify variable by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/832
* fix(deps): move cross-spawn to 7.1.1 by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/834
* chore: rule executions by @kbrandt-hs in https://github.com/hyperi-io/dfe-ui/pull/830
* chore(dfe-engine-types): sync from dfe-engine by @hypersec-ci-bot[bot] in https://github.com/hyperi-io/dfe-ui/pull/835
* fix(deps): move minimatch to 11.0.10 by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/836
* fix(ui): wrap a notification card action below its text by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/838
* fix(rules): correct rule execution text and wrap card headers by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/837
* fix(rules): stop rule detail values clipping in a narrow panel by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/839
* chore(dfe-engine-types): sync from dfe-engine by @hypersec-ci-bot[bot] in https://github.com/hyperi-io/dfe-ui/pull/840
* fix(deps): update console dependencies by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/841
* fix(deps): move protobufjs to 7.6.6 by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/843
* fix(security): accept css-what advisories limited to the icon build by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/844
* fix(security): encode observe path segments by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/845
* fix(security): cap CSV and fetcher YAML input by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/849
* fix(lists): type sort fields and filters from the engine spec by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/853
* fix: refuse a reserved source name inline by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/857

## [1.7.48](https://github.com/hyperi-io/dfe-ui/compare/v1.7.47...v1.7.48) (2026-12-01)

### What's Changed
* fix(console): offer suggestions on open options by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/811
* chore(dfe-engine-types): sync from dfe-engine by @hypersec-ci-bot[bot] in https://github.com/hyperi-io/dfe-ui/pull/812
* fix(console): reset a stored option to its default by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/813
* fix(console): show a stale revision as a conflict by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/814
* chore(dfe-engine-types): sync from dfe-engine by @hypersec-ci-bot[bot] in https://github.com/hyperi-io/dfe-ui/pull/815
* fix(rules): update rules, hunts and schemas from #816 by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/819

## [1.7.47](https://github.com/hyperi-io/dfe-ui/compare/v1.7.46...v1.7.47) (2026-11-27)

### What's Changed
* fix(auth): correct the setup wizard's re-auth prompt by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/795
* fix(auth): name the action in re-auth prompts by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/796
* fix(apps): show Argo CD sync state in the status card by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/797
* fix: start a catalogue add on its default intake by @kazmosahebi in https://github.com/hyperi-io/dfe-ui/pull/800
* fix(rules): fix on-demand rule runs and hunt executions by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/799
* test(e2e): cover Create Rule from a HyperDX search by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/804
* fix(console): sync engine types and fix form bugs by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/810

## [1.7.46](https://github.com/hyperi-io/dfe-ui/compare/v1.7.45...v1.7.46) (2026-11-23)

### What's Changed
* docs(console): match the docs to the code by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/738
* docs(api-client): link the engine types sync workflow by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/740
* fix(e2e): replace the Elastic-derived upload mock and archive reader by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/741
* docs(contributing): drop the DCO sign-off requirement by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/742
* docs(console): correct docs and redraw all ten Mermaid diagrams by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/743
* fix: 719 fixui ingest rules refactor by @kbrandt-hs in https://github.com/hyperi-io/dfe-ui/pull/745
* fix(console): fix three display errors by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/749
* fix(hunts): show and set a hunt's enabled state by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/744
* fix(e2e): match the hunt heading with a string by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/751
* docs(diagrams): apply the house diagram style by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/753
* docs(architecture): reshape the architecture page and its part pages by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/754
* fix(deps): move Next.js to 16.4.6 by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/755
* docs(diagrams): drop per-diagram config from 4 non-flowchart diagrams by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/756
* chore(dfe-engine-types): sync from dfe-engine by @hypersec-ci-bot[bot] in https://github.com/hyperi-io/dfe-ui/pull/752
* chore(dfe-engine-types): sync from dfe-engine by @hypersec-ci-bot[bot] in https://github.com/hyperi-io/dfe-ui/pull/760
* fix(ui): show no telemetry on the status card by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/762
* fix(orgs): set your own organisation in the console by @kazmosahebi in https://github.com/hyperi-io/dfe-ui/pull/761
* fix(ci): default main releases to candidates by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/765
* fix(console): remove the WASM Transforms page by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/759
* chore(dfe-engine-types): sync from dfe-engine by @hypersec-ci-bot[bot] in https://github.com/hyperi-io/dfe-ui/pull/767
* fix(console): label dormant sources and show dashes for empty fields by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/768
* fix(platform): remove the unused PlatformToolbar by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/770
* fix(settings): organisation roles, sign-in links and re-auth by @kazmosahebi in https://github.com/hyperi-io/dfe-ui/pull/771
* chore(dfe-engine-types): sync from dfe-engine by @hypersec-ci-bot[bot] in https://github.com/hyperi-io/dfe-ui/pull/773
* fix(settings): use function matchers for account rows and cells by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/774
* fix(console): add Field Maps to Detect sidebar by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/772
* fix(console): show a short message for an HTML error page by @catinspace-au in https://github.com/hyperi-io/dfe-ui/pull/775

## [1.7.45](https://github.com/hyperi-io/dfe-ui/compare/v1.7.44...v1.7.45) (2026-11-15)

### Bug Fixes

* 720 fixui source details view ([#731](https://github.com/hyperi-io/dfe-ui/issues/731)) ([f81de7a](https://github.com/hyperi-io/dfe-ui/commit/f81de7a7cf9d99614755a018c184e3f8c1ae94e2))
* **apps:** tidy the Components page ([#717](https://github.com/hyperi-io/dfe-ui/issues/717)) ([09a23db](https://github.com/hyperi-io/dfe-ui/commit/09a23db8dd2431062b2bae3deb10d986830c4139))
* **chart:** assemble the thin chart on scalo-service 2.14.30 ([#736](https://github.com/hyperi-io/dfe-ui/issues/736)) ([b7585c6](https://github.com/hyperi-io/dfe-ui/commit/b7585c682c5604beda33e1e7700160d158456c18))
* **e2e:** escape test values in locator patterns with one helper ([1d89a6c](https://github.com/hyperi-io/dfe-ui/commit/1d89a6c001c16004a42aa4979ed36aa95f82164f))
* fix meta schema info label padding ([#730](https://github.com/hyperi-io/dfe-ui/issues/730)) ([59b263c](https://github.com/hyperi-io/dfe-ui/commit/59b263cdfd7043cc651e41c1b7035de5bb83cf6a))

## [1.7.44](https://github.com/hyperi-io/dfe-ui/compare/v1.7.43...v1.7.44) (2026-11-12)

### Bug Fixes

* 722 fixui hunts createupdate   allow create rule from form ([#726](https://github.com/hyperi-io/dfe-ui/issues/726)) ([48b77bd](https://github.com/hyperi-io/dfe-ui/commit/48b77bdc430c325d840740d41b04f168407eef4a))
* 723-fixui-fix-fetching-all-source-details-on-source-list ([#725](https://github.com/hyperi-io/dfe-ui/issues/725)) ([649feed](https://github.com/hyperi-io/dfe-ui/commit/649feedb2ba685bbe5dc385b2118fcba4b6f3577))

## [1.7.43](https://github.com/hyperi-io/dfe-ui/compare/v1.7.42...v1.7.43) (2026-11-11)

### Bug Fixes

* **console:** read the column vocabulary from the engine ([33df50e](https://github.com/hyperi-io/dfe-ui/commit/33df50e182d555477d735632f9a342a442e759b7))
* **sources:** read engine limits from its OpenAPI ([72bb1a5](https://github.com/hyperi-io/dfe-ui/commit/72bb1a55992f4a9d71b25d8d07f51f5da356efe6)), closes [#1131](https://github.com/hyperi-io/dfe-ui/issues/1131)

## [1.7.42](https://github.com/hyperi-io/dfe-ui/compare/v1.7.41...v1.7.42) (2026-11-11)

### Bug Fixes

* **components:** show the usage range as its own menu ([da15750](https://github.com/hyperi-io/dfe-ui/commit/da1575049c62ff93cb5c54a5d825de51d9c3a788))

## [1.7.41](https://github.com/hyperi-io/dfe-ui/compare/v1.7.40...v1.7.41) (2026-11-11)

### Bug Fixes

* **apps:** fit the History card's table to its card ([ac6f86c](https://github.com/hyperi-io/dfe-ui/commit/ac6f86cb9fe99dfcc7f3b566396780b591e3a496))
* **hunts:** use the engine's store name rule for alert destinations ([62d4301](https://github.com/hyperi-io/dfe-ui/commit/62d43013a7cf0b6869df93922bcc9543547c3df2))
* **rules:** show the alert volume preview when a rule is saved ([08e76a2](https://github.com/hyperi-io/dfe-ui/commit/08e76a29ea3e9c239e76329bdb6e8601ed379958))

## [1.7.40](https://github.com/hyperi-io/dfe-ui/compare/v1.7.39...v1.7.40) (2026-11-10)

### Bug Fixes

* **apps:** show Components totals/history and Platform settings ([#698](https://github.com/hyperi-io/dfe-ui/issues/698)) ([1e46b6d](https://github.com/hyperi-io/dfe-ui/commit/1e46b6d6a0f031802990d3c00723a9938863f6e7))
* **apps:** show each change once when history pages shift ([6c8db37](https://github.com/hyperi-io/dfe-ui/commit/6c8db37987230cad870a24bea702e92814397dd0))
* **components:** keep the discovery label under the dfe-hyperdx id ([03ceec9](https://github.com/hyperi-io/dfe-ui/commit/03ceec902df3f863e260d76d2bfdf1d40fdb8189))
* **components:** label the hyperdx tab "discovery" ([#701](https://github.com/hyperi-io/dfe-ui/issues/701)) ([15b64d9](https://github.com/hyperi-io/dfe-ui/commit/15b64d9927f3107a24ab5f3f2f68e29f955ee979))
* **dev:** keep the smoke run's secrets out of files and the log ([3144bc8](https://github.com/hyperi-io/dfe-ui/commit/3144bc87a9d067e3e80ec4da3af6d149b2660568)), closes [#7](https://github.com/hyperi-io/dfe-ui/issues/7) [#8](https://github.com/hyperi-io/dfe-ui/issues/8)
* **docs:** correct console feature and fork names ([#700](https://github.com/hyperi-io/dfe-ui/issues/700)) ([9eb3b4d](https://github.com/hyperi-io/dfe-ui/commit/9eb3b4df4231bb8c8d03352e64a33bc599b0e93c))

## [1.7.39](https://github.com/hyperi-io/dfe-ui/compare/v1.7.38...v1.7.39) (2026-11-10)

### Bug Fixes

* **console:** fix five console defects ([ae80d48](https://github.com/hyperi-io/dfe-ui/commit/ae80d48ed5ed60fd66c3cd156893ade5d1c01069))
* **console:** show the library tag arrow as an icon ([bffa761](https://github.com/hyperi-io/dfe-ui/commit/bffa76110c7c3fda3f8ad80d6c83419e88154261))
* **dev:** smoke-test engine and console on macOS ([6991715](https://github.com/hyperi-io/dfe-ui/commit/6991715efce7ac638faf6016b855b1650f3c2a09))
* **e2e:** add console journey specs ([0f22cb9](https://github.com/hyperi-io/dfe-ui/commit/0f22cb90f60f0c84e65a28ee8fa5221a36184f65))

## [1.7.38](https://github.com/hyperi-io/dfe-ui/compare/v1.7.37...v1.7.38) (2026-11-09)

### Bug Fixes

* **console:** support the engine 2.2.2 API ([#688](https://github.com/hyperi-io/dfe-ui/issues/688)) ([55f9fe4](https://github.com/hyperi-io/dfe-ui/commit/55f9fe49e8cd547c36ab43ea978122f9df01053a))
* **e2e:** cover the setup wizard's source step ([fe6a024](https://github.com/hyperi-io/dfe-ui/commit/fe6a0249331fab595356fe194920397be9df09b9))

## [1.7.37](https://github.com/hyperi-io/dfe-ui/compare/v1.7.36...v1.7.37) (2026-11-03)

### Bug Fixes

* **sources:** support external origin and transform pipelines ([#684](https://github.com/hyperi-io/dfe-ui/issues/684)) ([339b1af](https://github.com/hyperi-io/dfe-ui/commit/339b1af31bb88fc9ba3f358d9e2a73c94aedbd57))
* **ui:** use the engine's DFE_ENGINE_ prefix ([#682](https://github.com/hyperi-io/dfe-ui/issues/682)) ([b92f82c](https://github.com/hyperi-io/dfe-ui/commit/b92f82c51e3f127abb2d562965ef668903f194e9))

## [1.7.36](https://github.com/hyperi-io/dfe-ui/compare/v1.7.35...v1.7.36) (2026-11-01)

### Bug Fixes

* announce form errors and keep them from moving the form ([#637](https://github.com/hyperi-io/dfe-ui/issues/637)) ([1adb8ff](https://github.com/hyperi-io/dfe-ui/commit/1adb8ff354ffbb446c5b5738011667fb5e74a7d3)), closes [#cf1322](https://github.com/hyperi-io/dfe-ui/issues/cf1322) [#cf1322](https://github.com/hyperi-io/dfe-ui/issues/cf1322)
* ask for the variant when a source runs the elastic transform ([#645](https://github.com/hyperi-io/dfe-ui/issues/645)) ([884ffbd](https://github.com/hyperi-io/dfe-ui/commit/884ffbd094a5435a815cc58edd69149e84269284))
* clear the osv-scanner findings ([#632](https://github.com/hyperi-io/dfe-ui/issues/632)) ([7661b11](https://github.com/hyperi-io/dfe-ui/commit/7661b11a6a15ff3fe898044bff9218b96b795808))
* clearer org, hunt and rule notices ([#638](https://github.com/hyperi-io/dfe-ui/issues/638)) ([58d8269](https://github.com/hyperi-io/dfe-ui/commit/58d82695f986903fd744899bce76cd8b58acb171))
* close the console holes and give engine calls their own deadlines ([#673](https://github.com/hyperi-io/dfe-ui/issues/673)) ([396ce3b](https://github.com/hyperi-io/dfe-ui/commit/396ce3b9a07ca345eebcdda57c3d81061351d238)), closes [#662](https://github.com/hyperi-io/dfe-ui/issues/662)
* declare the peers yarn install warned about ([#657](https://github.com/hyperi-io/dfe-ui/issues/657)) ([93d345d](https://github.com/hyperi-io/dfe-ui/commit/93d345dfec7a48e952196e3a69c8a2896fcbd09c))
* **dfe-ui:** fix forms, sessions and keys ([#679](https://github.com/hyperi-io/dfe-ui/issues/679)) ([48a4dd5](https://github.com/hyperi-io/dfe-ui/commit/48a4dd59b22b25647f06a52264c236a20781a1da))
* drop the Files picker that never had anything to pick ([#647](https://github.com/hyperi-io/dfe-ui/issues/647)) ([acedc5e](https://github.com/hyperi-io/dfe-ui/commit/acedc5eb436497103c24432004530fd3d89e9067))
* drop the unused helm variable update hook ([#633](https://github.com/hyperi-io/dfe-ui/issues/633)) ([8909905](https://github.com/hyperi-io/dfe-ui/commit/8909905f58d54a369b2c8d51f9fb6aed76942ea3))
* give each setup step one forward action and a visible Skip ([#649](https://github.com/hyperi-io/dfe-ui/issues/649)) ([e0b5381](https://github.com/hyperi-io/dfe-ui/commit/e0b5381b7c449c99b333067c7889d44552cb295c))
* keep the dark warning notification title at AA contrast ([#670](https://github.com/hyperi-io/dfe-ui/issues/670)) ([94c8191](https://github.com/hyperi-io/dfe-ui/commit/94c81912dfa8ca3871becc6eb3273bccb642da1a))
* keep the sidebar footer off the nav ([#634](https://github.com/hyperi-io/dfe-ui/issues/634)) ([fb8429f](https://github.com/hyperi-io/dfe-ui/commit/fb8429fc2ad20b6a876885fd92081b35a8f89b76))
* keep the subtle notification text at AA contrast ([#667](https://github.com/hyperi-io/dfe-ui/issues/667)) ([7c30a3a](https://github.com/hyperi-io/dfe-ui/commit/7c30a3a103562c406889a2699ba25536064d8992))
* land a read-only viewer on Search instead of Sources ([#642](https://github.com/hyperi-io/dfe-ui/issues/642)) ([c9c9828](https://github.com/hyperi-io/dfe-ui/commit/c9c9828bcacf7e5c7763264dda220936a04b4694))
* let a keyboard user reach why an action is disabled ([#651](https://github.com/hyperi-io/dfe-ui/issues/651)) ([454c0ef](https://github.com/hyperi-io/dfe-ui/commit/454c0ef07350c7b696f4a27caebd6719d03ff2a5))
* let tests see what antd hides by class ([#668](https://github.com/hyperi-io/dfe-ui/issues/668)) ([1408fe1](https://github.com/hyperi-io/dfe-ui/commit/1408fe13509533e6775da97e4c5df694beb70c21))
* let the origin form's late frames run before jsdom goes ([#650](https://github.com/hyperi-io/dfe-ui/issues/650)) ([3f19847](https://github.com/hyperi-io/dfe-ui/commit/3f19847bcc08a8bffc27be74c2f3f85e135a11ac))
* list every drifted source and stop flagging one header as drift ([#655](https://github.com/hyperi-io/dfe-ui/issues/655)) ([e94018b](https://github.com/hyperi-io/dfe-ui/commit/e94018b62383a90efb34eaf9424ffacf5aa5d7a8))
* prove a session the engine ended signs out once ([#641](https://github.com/hyperi-io/dfe-ui/issues/641)) ([4096f59](https://github.com/hyperi-io/dfe-ui/commit/4096f59d6176008a15285485ff5a1b5754708dc6))
* put navy text on primary buttons so they read at 6.94:1 ([#646](https://github.com/hyperi-io/dfe-ui/issues/646)) ([37ebd99](https://github.com/hyperi-io/dfe-ui/commit/37ebd9913db3d074b15e5c1eb49c5a47ffbd7791))
* put the source tree actions beside the name, not over it ([#644](https://github.com/hyperi-io/dfe-ui/issues/644)) ([6b7c377](https://github.com/hyperi-io/dfe-ui/commit/6b7c377c7f03d6f64decb0fd65e68f11ccb0b263))
* require a variant when switching to elastic ([#661](https://github.com/hyperi-io/dfe-ui/issues/661)) ([6944062](https://github.com/hyperi-io/dfe-ui/commit/694406252604d10ab0283457d35c50c0b9f78afe))
* say why the Sources list is refused, and stop selecting a main that is not there ([#666](https://github.com/hyperi-io/dfe-ui/issues/666)) ([a61d8e1](https://github.com/hyperi-io/dfe-ui/commit/a61d8e15cb2cf4139a8381f267a792bdd3b2e78c)), closes [#664](https://github.com/hyperi-io/dfe-ui/issues/664)
* **security:** bump glob and minimatch, typecheck source packages ([#680](https://github.com/hyperi-io/dfe-ui/issues/680)) ([f9fdb96](https://github.com/hyperi-io/dfe-ui/commit/f9fdb96755178f0a16fc044c11f60a046df234bb))
* **security:** record glob and minimatch as build-time only ([#676](https://github.com/hyperi-io/dfe-ui/issues/676)) ([f9afd36](https://github.com/hyperi-io/dfe-ui/commit/f9afd360cfd5a49f2d8e08535595915b21f7f7db))
* show a read-only user no create buttons they cannot use ([#643](https://github.com/hyperi-io/dfe-ui/issues/643)) ([a05c483](https://github.com/hyperi-io/dfe-ui/commit/a05c4830b9ac49d50c826b597fa323a7b5fa1563))
* show an object change value as JSON in the action detail ([#677](https://github.com/hyperi-io/dfe-ui/issues/677)) ([01a2c30](https://github.com/hyperi-io/dfe-ui/commit/01a2c307ef2206736efe28d246c4ba7b8f626493))
* show the ClickHouse RBAC reconcile result as a table ([#636](https://github.com/hyperi-io/dfe-ui/issues/636)) ([aaff5c8](https://github.com/hyperi-io/dfe-ui/commit/aaff5c87c6c71303efa89d66c5e74709617927ea))
* show the engine's reason on the Helm tab ([#660](https://github.com/hyperi-io/dfe-ui/issues/660)) ([c14bb3a](https://github.com/hyperi-io/dfe-ui/commit/c14bb3a3775037d585f45166fe1948b87920618f))
* show what Apply defaults did to each source's table ([#654](https://github.com/hyperi-io/dfe-ui/issues/654)) ([04442c6](https://github.com/hyperi-io/dfe-ui/commit/04442c62e78c7ea8b493696a587548077a2e1bd3))
* source catalogue setup wizard ([#671](https://github.com/hyperi-io/dfe-ui/issues/671)) ([fda9461](https://github.com/hyperi-io/dfe-ui/commit/fda94615966b616e73bc0975505d487b8c8fa11a))
* stop dfe-ui tests timing out on slow runners ([#653](https://github.com/hyperi-io/dfe-ui/issues/653)) ([f9d1cbc](https://github.com/hyperi-io/dfe-ui/commit/f9d1cbc93d88bbcf93e6b7eac35b1dc23ed17db4))
* tell an open group form when its saved link moved ([#652](https://github.com/hyperi-io/dfe-ui/issues/652)) ([957a753](https://github.com/hyperi-io/dfe-ui/commit/957a753cdb3e14b44dec2c7579c69063f4655cdc))
* tidy the Views tab and field map controls ([#635](https://github.com/hyperi-io/dfe-ui/issues/635)) ([4de8639](https://github.com/hyperi-io/dfe-ui/commit/4de8639d840d4dfbfdf508747dcbc469d88d8769))
* write the console's server logs as scalo JSON on stdout ([#648](https://github.com/hyperi-io/dfe-ui/issues/648)) ([dca6a2e](https://github.com/hyperi-io/dfe-ui/commit/dca6a2eb4119e0726f601cd3787269428a632792))

## [1.7.35](https://github.com/hyperi-io/dfe-ui/compare/v1.7.34...v1.7.35) (2026-10-28)

### Bug Fixes

* close the rc.13 review follow-ups on the version list and the flow constant ([#630](https://github.com/hyperi-io/dfe-ui/issues/630)) ([cebafd2](https://github.com/hyperi-io/dfe-ui/commit/cebafd288af9fd10bddf58c3e524f065fbddc57d))
* declare the repo classification as product ([#623](https://github.com/hyperi-io/dfe-ui/issues/623)) ([f35e152](https://github.com/hyperi-io/dfe-ui/commit/f35e15263dea37b89c780761606ba449123d1109))
* **deps:** move fast-uri to 3.1.9 and drop its lapsed scanner ignores ([#622](https://github.com/hyperi-io/dfe-ui/issues/622)) ([1d55e00](https://github.com/hyperi-io/dfe-ui/commit/1d55e00f8f137747698b21ef4c84d936d5ddbb52))
* keep the login, change-password and no-access cards readable in dark mode ([#626](https://github.com/hyperi-io/dfe-ui/issues/626)) ([0c9f308](https://github.com/hyperi-io/dfe-ui/commit/0c9f30887b6259287ee8ac2df28d359623c0f6bf))
* open a source at its current version instead of assuming 1.0.0 ([#629](https://github.com/hyperi-io/dfe-ui/issues/629)) ([a90db09](https://github.com/hyperi-io/dfe-ui/commit/a90db09ab8227cad0e2344b7b6b5ff5689ec9c22))
* refuse a whole fetcher file in a fetcher source's Config and say what belongs there ([#627](https://github.com/hyperi-io/dfe-ui/issues/627)) ([ff432b7](https://github.com/hyperi-io/dfe-ui/commit/ff432b7393276a34f502cb22e179b10a0f0c7028))
* show the GitOps log as a readable record ([#628](https://github.com/hyperi-io/dfe-ui/issues/628)) ([1760ae9](https://github.com/hyperi-io/dfe-ui/commit/1760ae901dd0b30ecd1e14222e00f62e2949e1e9))
* source catalogue tweaks ([#620](https://github.com/hyperi-io/dfe-ui/issues/620)) ([c4d48a1](https://github.com/hyperi-io/dfe-ui/commit/c4d48a1cda518d7088a7161c96b22043aefd0ec1))

## [1.7.34](https://github.com/hyperi-io/dfe-ui/compare/v1.7.33...v1.7.34) (2026-10-26)

### Bug Fixes

* **deps:** update dependency cronstrue to v3.33.0 ([#613](https://github.com/hyperi-io/dfe-ui/issues/613)) ([de3baf8](https://github.com/hyperi-io/dfe-ui/commit/de3baf8ca92456e861fd9e892ec1fdc497599903))
* **deps:** update node-dependencies ([#607](https://github.com/hyperi-io/dfe-ui/issues/607)) ([3c78356](https://github.com/hyperi-io/dfe-ui/commit/3c7835631a8bb828a18bbf552f4dde5e8e88bd33))
* hold ace-builds below 1.45 until the YAML worker shim is reviewed ([#612](https://github.com/hyperi-io/dfe-ui/issues/612)) ([70e43c7](https://github.com/hyperi-io/dfe-ui/commit/70e43c7a6cadd7c7fe55bb8004d47d22f0e26775))
* release the multi-entry catalogue selection ([#619](https://github.com/hyperi-io/dfe-ui/issues/619)) ([31f581d](https://github.com/hyperi-io/dfe-ui/commit/31f581d5244cc73f676865e0c6cdda4e32e641e7)), closes [#618](https://github.com/hyperi-io/dfe-ui/issues/618)
* source catalogue behaviour ([#618](https://github.com/hyperi-io/dfe-ui/issues/618)) ([1cd5671](https://github.com/hyperi-io/dfe-ui/commit/1cd56715ae0afefbcc1490191df9cc5f22cf00bd))
* state the 7 day release age on the ace-builds renovate hold ([1f1d1e3](https://github.com/hyperi-io/dfe-ui/commit/1f1d1e3dccb38571e9246efac975f86fb3658b27))

## [1.7.33](https://github.com/hyperi-io/dfe-ui/compare/v1.7.32...v1.7.33) (2026-10-25)

### Bug Fixes

* **deps:** update the node base image digest to 43b9ba1 ([87d8d89](https://github.com/hyperi-io/dfe-ui/commit/87d8d89fbef6d65354c8e72b74e7963ad69de829))

## [1.7.32](https://github.com/hyperi-io/dfe-ui/compare/v1.7.31...v1.7.32) (2026-10-25)

### Bug Fixes

* require a schema on Own table, read receiver rules, fix the e2e specs ([#603](https://github.com/hyperi-io/dfe-ui/issues/603)) ([0fa4dc5](https://github.com/hyperi-io/dfe-ui/commit/0fa4dc52b82d92bd9c97a3044aedf4132f227945))

## [1.7.31](https://github.com/hyperi-io/dfe-ui/compare/v1.7.30...v1.7.31) (2026-10-25)

### Bug Fixes

* edit compound source matches and order the receiver's rule blocks ([#601](https://github.com/hyperi-io/dfe-ui/issues/601)) ([ee94ac7](https://github.com/hyperi-io/dfe-ui/commit/ee94ac709f3255e69c21401e67b0848e4a6d1df8))

## [1.7.30](https://github.com/hyperi-io/dfe-ui/compare/v1.7.29...v1.7.30) (2026-10-24)

### Bug Fixes

* **security:** update zod to 4.6.7 and undici to 7.30.1 and 8.12.2 ([#602](https://github.com/hyperi-io/dfe-ui/issues/602)) ([f80b3d1](https://github.com/hyperi-io/dfe-ui/commit/f80b3d190147b87e9f5dbd89a4a01bdc1b0e2250))

## [1.7.29](https://github.com/hyperi-io/dfe-ui/compare/v1.7.28...v1.7.29) (2026-10-23)

### Bug Fixes

* offer catalogue sources by variant and availability ([#598](https://github.com/hyperi-io/dfe-ui/issues/598)) ([40a62f1](https://github.com/hyperi-io/dfe-ui/commit/40a62f1cf0fb5e9887f67639fd9c80f414fe488e))

## [1.7.28](https://github.com/hyperi-io/dfe-ui/compare/v1.7.27...v1.7.28) (2026-10-22)

### Bug Fixes

* answer 503 when the engine is unreachable and serve /brand without login ([#592](https://github.com/hyperi-io/dfe-ui/issues/592)) ([100de14](https://github.com/hyperi-io/dfe-ui/commit/100de14b3c000d869da62b4038ec7e04dd94b6f8))
* time out the engine probe, tidy error pages ([#593](https://github.com/hyperi-io/dfe-ui/issues/593)) ([db54bcb](https://github.com/hyperi-io/dfe-ui/commit/db54bcb619ef9dcc4b2e9015e57513e256b177ba))

## [1.7.27](https://github.com/hyperi-io/dfe-ui/compare/v1.7.26...v1.7.27) (2026-10-22)

### Bug Fixes

* **deps:** dedupe vite onto 8.3.4 so no 8.2.x launch-editor remains ([#585](https://github.com/hyperi-io/dfe-ui/issues/585)) ([90bb40f](https://github.com/hyperi-io/dfe-ui/commit/90bb40f3f8cac67ce7498ed86d785c187396a8a0)), closes [#153](https://github.com/hyperi-io/dfe-ui/issues/153) [#154](https://github.com/hyperi-io/dfe-ui/issues/154) [#155](https://github.com/hyperi-io/dfe-ui/issues/155)
* **deps:** update storybook to 10.6.2 for CVE-2026-114125 ([#586](https://github.com/hyperi-io/dfe-ui/issues/586)) ([cee0c99](https://github.com/hyperi-io/dfe-ui/commit/cee0c991aecec6759d253eb25e952a2d6f8efb6e)), closes [#156](https://github.com/hyperi-io/dfe-ui/issues/156)
* **security:** update next to 16.4.1 for two RCEs ([#591](https://github.com/hyperi-io/dfe-ui/issues/591)) ([2f2eb1c](https://github.com/hyperi-io/dfe-ui/commit/2f2eb1c4bd67d4d0ad421a6990976b7f6867777b))
* **security:** update vitest to 4.1.12 for the @vitest/mocker advisories ([#590](https://github.com/hyperi-io/dfe-ui/issues/590)) ([a3489eb](https://github.com/hyperi-io/dfe-ui/commit/a3489eb4da5dd0ec3513f6501f4fe7af3aa4d6cb)), closes [#157](https://github.com/hyperi-io/dfe-ui/issues/157) [#158](https://github.com/hyperi-io/dfe-ui/issues/158)

## [1.7.26](https://github.com/hyperi-io/dfe-ui/compare/v1.7.25...v1.7.26) (2026-10-21)

### Bug Fixes

* run audit and broad bug fixes ([#584](https://github.com/hyperi-io/dfe-ui/issues/584)) ([dd4bdc9](https://github.com/hyperi-io/dfe-ui/commit/dd4bdc916d7863a5f90ad8f027d34acb9f1ed01b))

## [1.7.25](https://github.com/hyperi-io/dfe-ui/compare/v1.7.24...v1.7.25) (2026-10-20)

### Bug Fixes

* copy the repo scripts into the image build so the type check passes ([#581](https://github.com/hyperi-io/dfe-ui/issues/581)) ([a6f3179](https://github.com/hyperi-io/dfe-ui/commit/a6f31792b31c996c33adfe1a5de1e3852d118e8f))

## [1.7.24](https://github.com/hyperi-io/dfe-ui/compare/v1.7.23...v1.7.24) (2026-10-19)

### Bug Fixes

* user account bugs and styles ([#577](https://github.com/hyperi-io/dfe-ui/issues/577)) ([ed9bd1b](https://github.com/hyperi-io/dfe-ui/commit/ed9bd1b23465d1ff00955016347213b731561f13))

## [1.7.23](https://github.com/hyperi-io/dfe-ui/compare/v1.7.22...v1.7.23) (2026-10-19)

### Bug Fixes

* fix sample events ([#576](https://github.com/hyperi-io/dfe-ui/issues/576)) ([1ce078a](https://github.com/hyperi-io/dfe-ui/commit/1ce078a3b74f9e7ef4fbec10412412facb7f477f))
* type the repository scope as the engine enum ([#572](https://github.com/hyperi-io/dfe-ui/issues/572)) ([ed56df9](https://github.com/hyperi-io/dfe-ui/commit/ed56df94f0625327bc94fa188068d124a88e7100)), closes [#923](https://github.com/hyperi-io/dfe-ui/issues/923)

## [1.7.22](https://github.com/hyperi-io/dfe-ui/compare/v1.7.21...v1.7.22) (2026-10-17)

### Bug Fixes

* build the image's JS on the native platform ([a572878](https://github.com/hyperi-io/dfe-ui/commit/a572878e2ce37bb6a8cea20f13be8b8b459d5e65))
* follow engine [#900](https://github.com/hyperi-io/dfe-ui/issues/900) org and hunt contract ([ddb1ff4](https://github.com/hyperi-io/dfe-ui/commit/ddb1ff4b212d5d7b3810e38237caa835d25b87b3))
* render on scalo-service 2.14.15 ([9992fa8](https://github.com/hyperi-io/dfe-ui/commit/9992fa84d8ab936a33f71a085dbe9ad0e03c14b0))

## [1.7.21](https://github.com/hyperi-io/dfe-ui/compare/v1.7.20...v1.7.21) (2026-10-17)

### Bug Fixes

* catalogue reach, fetcher Processing tab, pool labels ([#564](https://github.com/hyperi-io/dfe-ui/issues/564)) ([c84ce34](https://github.com/hyperi-io/dfe-ui/commit/c84ce34a6ce9cb69e2df647f94cb852985a237a0))

## [1.7.20](https://github.com/hyperi-io/dfe-ui/compare/v1.7.19...v1.7.20) (2026-10-17)

### Bug Fixes

* **deps:** update Node.js to 7f486ca ([#560](https://github.com/hyperi-io/dfe-ui/issues/560)) ([bab9e46](https://github.com/hyperi-io/dfe-ui/commit/bab9e46e023063814d6f745886a97da0f37e87b4))
* fix catalogue and filters ([#561](https://github.com/hyperi-io/dfe-ui/issues/561)) ([a6bef95](https://github.com/hyperi-io/dfe-ui/commit/a6bef9515f71060b37bf4617617425edaf922ef2))
* fix filters ([#562](https://github.com/hyperi-io/dfe-ui/issues/562)) ([2e75cba](https://github.com/hyperi-io/dfe-ui/commit/2e75cba36557a75528a75b8f508bea84fd50f163))

## [1.7.19](https://github.com/hyperi-io/dfe-ui/compare/v1.7.18...v1.7.19) (2026-10-15)

### Bug Fixes

* fix account management bugs ([#552](https://github.com/hyperi-io/dfe-ui/issues/552)) ([d8f7c0e](https://github.com/hyperi-io/dfe-ui/commit/d8f7c0ed33c5174b4aba326fae09fa234e64e5bb))

## [1.7.18](https://github.com/hyperi-io/dfe-ui/compare/v1.7.17...v1.7.18) (2026-10-15)

### Bug Fixes

* send what a source save means ([#559](https://github.com/hyperi-io/dfe-ui/issues/559)) ([e2a6f70](https://github.com/hyperi-io/dfe-ui/commit/e2a6f70fe2d9423d3d307fc0440b192a62c8c5b4))

## [1.7.17](https://github.com/hyperi-io/dfe-ui/compare/v1.7.16...v1.7.17) (2026-10-15)

### Bug Fixes

* keep a source's views when its Views tab is hidden ([#557](https://github.com/hyperi-io/dfe-ui/issues/557)) ([86aff5b](https://github.com/hyperi-io/dfe-ui/commit/86aff5b4f81f7bb2ca0c4acd6a0157c216be51bc))

## [1.7.16](https://github.com/hyperi-io/dfe-ui/compare/v1.7.15...v1.7.16) (2026-10-15)

### Bug Fixes

* hide Sigma from view standards and fix the field-map pin ([#555](https://github.com/hyperi-io/dfe-ui/issues/555)) ([42e1ac6](https://github.com/hyperi-io/dfe-ui/commit/42e1ac6d15c8f74e4fc9fd1c79a9a1eb556884fc))

## [1.7.15](https://github.com/hyperi-io/dfe-ui/compare/v1.7.14...v1.7.15) (2026-10-14)

### Bug Fixes

* one working password reset per recovery account ([#550](https://github.com/hyperi-io/dfe-ui/issues/550)) ([a735924](https://github.com/hyperi-io/dfe-ui/commit/a7359246f9ec3e89d04af2d7c6f06ee135df4b95))

## [1.7.14](https://github.com/hyperi-io/dfe-ui/compare/v1.7.13...v1.7.14) (2026-10-13)

### Bug Fixes

* clear leftover OpenTelemetry, Alert and act warnings ([#530](https://github.com/hyperi-io/dfe-ui/issues/530)) ([7071cd4](https://github.com/hyperi-io/dfe-ui/commit/7071cd46b8df6ad6ce8fed0010e3166d9b366773))
* declare dfe-core-ui peers, widen test waits ([#528](https://github.com/hyperi-io/dfe-ui/issues/528)) ([9195c55](https://github.com/hyperi-io/dfe-ui/commit/9195c55e82a0afcd7de46d1280dd4c23d2a6442a))
* declare the peers third-party packages leave out ([#531](https://github.com/hyperi-io/dfe-ui/issues/531)) ([7dafd21](https://github.com/hyperi-io/dfe-ui/commit/7dafd21a12d4ea24e069b07dc94564596d7750ec))
* **deps:** move /metrics to @prometheus-io/client and refresh the node digest ([#536](https://github.com/hyperi-io/dfe-ui/issues/536)) ([6275380](https://github.com/hyperi-io/dfe-ui/commit/6275380f494cc884acffa8ce1ac19228b2aad246))
* fix bugs rules ([#543](https://github.com/hyperi-io/dfe-ui/issues/543)) ([1ed7895](https://github.com/hyperi-io/dfe-ui/commit/1ed78957c7a3ea62e7f4ab8fb2378b1d00c432ec))
* fix platform settings defaults apply ([#538](https://github.com/hyperi-io/dfe-ui/issues/538)) ([208a2f4](https://github.com/hyperi-io/dfe-ui/commit/208a2f48a7c9f263aaca4c0fba13edc34cb8bfa4))
* name the telemetry template that sets the OTLP endpoint ([#532](https://github.com/hyperi-io/dfe-ui/issues/532)) ([d5959bb](https://github.com/hyperi-io/dfe-ui/commit/d5959bb2223fdec99055efec24b3513c3221724b))
* say why an OIDC sign-in was refused, on the sign-in form ([#533](https://github.com/hyperi-io/dfe-ui/issues/533)) ([622b42c](https://github.com/hyperi-io/dfe-ui/commit/622b42ce0d63c12c22e11f3bbd5688612a9240f2)), closes [hyperi-io/dfe-engine#823](https://github.com/hyperi-io/dfe-engine/issues/823) [#488](https://github.com/hyperi-io/dfe-ui/issues/488)
* set a group's IdP link and rework the OIDC provider form ([#542](https://github.com/hyperi-io/dfe-ui/issues/542)) ([f6a7d4d](https://github.com/hyperi-io/dfe-ui/commit/f6a7d4d97ee419ac2f2b3474fa48de5adac84f8f)), closes [hyperi-io/dfe-engine#758](https://github.com/hyperi-io/dfe-engine/issues/758)

## [1.7.13](https://github.com/hyperi-io/dfe-ui/compare/v1.7.12...v1.7.13) (2026-10-11)

### Bug Fixes

* refuse new passwords over 72 bytes ([#526](https://github.com/hyperi-io/dfe-ui/issues/526)) ([1e87fe6](https://github.com/hyperi-io/dfe-ui/commit/1e87fe6e2783672b46cc9f6e4f1b9a4426f3b2b2))

## [1.7.12](https://github.com/hyperi-io/dfe-ui/compare/v1.7.11...v1.7.12) (2026-10-11)

### Bug Fixes

* adopt engine v1.22.21 sync states and names ([#524](https://github.com/hyperi-io/dfe-ui/issues/524)) ([2ada465](https://github.com/hyperi-io/dfe-ui/commit/2ada465b85196124cea166b6a14730dedd93b4ae))
* load only a same-origin YAML worker from the shim ([#521](https://github.com/hyperi-io/dfe-ui/issues/521)) ([9fcacca](https://github.com/hyperi-io/dfe-ui/commit/9fcaccab4d87a73aec45d87a3002f5e6fd776392))

## [1.7.11](https://github.com/hyperi-io/dfe-ui/compare/v1.7.10...v1.7.11) (2026-10-10)

### Bug Fixes

* show OIDC sync status, name form controls ([#519](https://github.com/hyperi-io/dfe-ui/issues/519)) ([1ed3b66](https://github.com/hyperi-io/dfe-ui/commit/1ed3b66e814229c39a1ad28e0da8da68626cbf8c))
* stop the YAML worker requesting 404 files ([#520](https://github.com/hyperi-io/dfe-ui/issues/520)) ([00ed48c](https://github.com/hyperi-io/dfe-ui/commit/00ed48c37f25c735b511e424c6438c2a4ea94463))

## [1.7.10](https://github.com/hyperi-io/dfe-ui/compare/v1.7.9...v1.7.10) (2026-10-10)

### Bug Fixes

* link errors to fields, mark required ones ([#518](https://github.com/hyperi-io/dfe-ui/issues/518)) ([dc285ed](https://github.com/hyperi-io/dfe-ui/commit/dc285eda3f1264956977e75e114b4c102c567e44)), closes [#516](https://github.com/hyperi-io/dfe-ui/issues/516)
* show form errors beside hints and make the hunt target table optional ([#516](https://github.com/hyperi-io/dfe-ui/issues/516)) ([bbae391](https://github.com/hyperi-io/dfe-ui/commit/bbae391111b64cef1f7361900a0b113f624dbed2))

## [1.7.9](https://github.com/hyperi-io/dfe-ui/compare/v1.7.8...v1.7.9) (2026-10-10)

### Bug Fixes

* accept the lint-only braces advisory with its reason ([#514](https://github.com/hyperi-io/dfe-ui/issues/514)) ([95e24ad](https://github.com/hyperi-io/dfe-ui/commit/95e24ad21f407c7ea38893bab1d89d37b5a3ac7f))
* match name fields to the engine's rules ([#515](https://github.com/hyperi-io/dfe-ui/issues/515)) ([e8950fd](https://github.com/hyperi-io/dfe-ui/commit/e8950fd7114eae15013e4e2696ce2950e366e058))

## [1.7.8](https://github.com/hyperi-io/dfe-ui/compare/v1.7.7...v1.7.8) (2026-10-10)

### Bug Fixes

* drop the Google admin email from the OIDC provider forms ([#512](https://github.com/hyperi-io/dfe-ui/issues/512)) ([fc6fb38](https://github.com/hyperi-io/dfe-ui/commit/fc6fb3824d951227a183fb032704d4e407dc9708))
* give the CI workflow an explicit permissions ceiling ([#509](https://github.com/hyperi-io/dfe-ui/issues/509)) ([5db7a49](https://github.com/hyperi-io/dfe-ui/commit/5db7a49ceeda38e76d5bba72efb790998a5637f5))
* match the OIDC provider forms to the engine ([#513](https://github.com/hyperi-io/dfe-ui/issues/513)) ([02049f2](https://github.com/hyperi-io/dfe-ui/commit/02049f2762aa58ace387051f8e44641d0b79e7e7))

## [1.7.7](https://github.com/hyperi-io/dfe-ui/compare/v1.7.6...v1.7.7) (2026-10-09)

### Bug Fixes

* clear next, sharp and source-map-js security advisories ([#502](https://github.com/hyperi-io/dfe-ui/issues/502)) ([a82a9d0](https://github.com/hyperi-io/dfe-ui/commit/a82a9d09f0978dcc3a6680e17648067d57b0934e))
* commit dfe-ui's deployment contract ([#501](https://github.com/hyperi-io/dfe-ui/issues/501)) ([4e2118c](https://github.com/hyperi-io/dfe-ui/commit/4e2118c17a5aec55f573d522dd0897e0cb9e5fd2))
* fix OIDC delete and soft delete users ([#507](https://github.com/hyperi-io/dfe-ui/issues/507)) ([2fdf52c](https://github.com/hyperi-io/dfe-ui/commit/2fdf52ce42e2f5f116b06d2dedf4fec5c59ef8e4))
* high priority issues asst ([#505](https://github.com/hyperi-io/dfe-ui/issues/505)) ([1125181](https://github.com/hyperi-io/dfe-ui/commit/11251811dc0df0262aa28f6254c89aa9ab904da6))

## [1.4.0](https://github.com/hyperi-io/dfe-ui/compare/v1.3.9...v1.4.0) (2026-08-31)

### Features

* app-management and library engine client ([e6eb78e](https://github.com/hyperi-io/dfe-ui/commit/e6eb78e7871c206efc5a3953908061469359788f))
* backing-service dials on the Components page ([bc379c1](https://github.com/hyperi-io/dfe-ui/commit/bc379c15909719ae98a1724cd70a8da914314580))
* consume the five app-management contract additions ([d5f3d44](https://github.com/hyperi-io/dfe-ui/commit/d5f3d44daf7d3a3e3d25f2297a101cc027b55a46))
* Playwright cover for the app-management surfaces ([b213419](https://github.com/hyperi-io/dfe-ui/commit/b213419146eded87e56953aebec9dcdce0f92131))
* tests for the app-management areas ([5f26213](https://github.com/hyperi-io/dfe-ui/commit/5f2621335367bb9f4f3e321b2ada735dd4d55360))
* the app-management specs run live against a gitops engine ([2438e42](https://github.com/hyperi-io/dfe-ui/commit/2438e423f7350dd9a1ba5c9216ec55310ad0046c))
* the three app-management areas ([d3f99f9](https://github.com/hyperi-io/dfe-ui/commit/d3f99f9cf4fd80228a2fb385f77305b0ae3c4558))

### Bug Fixes

* clone source 183 ([#184](https://github.com/hyperi-io/dfe-ui/issues/184)) ([52d698c](https://github.com/hyperi-io/dfe-ui/commit/52d698c0e4772fd7e3cedcb5cb5711c1b9aae53c))
* dfe-ui-version-172 ([#179](https://github.com/hyperi-io/dfe-ui/issues/179)) ([2bb1413](https://github.com/hyperi-io/dfe-ui/commit/2bb14131aa31bb85d8b6a541b2246eb0015299af))
* **observe:** give hunt results its own sidebar entry ([8a06473](https://github.com/hyperi-io/dfe-ui/commit/8a06473a66f30ad0632912d38002ebbf1ef93619))
* **test:** size the library scene's first-paint waits for a loaded runner ([72b3161](https://github.com/hyperi-io/dfe-ui/commit/72b316120758d5280abe4ed1065723678df5a255))
* **test:** the library scene waits take prettier's expanded call shape ([47925f0](https://github.com/hyperi-io/dfe-ui/commit/47925f05cd2f6c9773fd052b20384fcdbe339819))
* the schema list stops claiming to be empty while it loads ([b04e4cd](https://github.com/hyperi-io/dfe-ui/commit/b04e4cd87ebca2c30a84c457c3aa50eeed2a6c8a))

## [1.3.9](https://github.com/hyperi-io/dfe-ui/compare/v1.3.8...v1.3.9) (2026-08-23)

### Bug Fixes

* **setup-wizard:** advance break-glass step on completed_steps, not merged ([c8e654e](https://github.com/hyperi-io/dfe-ui/commit/c8e654ec3757dbf2743a7299ca81e27efbae198b)), closes [#170](https://github.com/hyperi-io/dfe-ui/issues/170)

## [1.3.8](https://github.com/hyperi-io/dfe-ui/compare/v1.3.7...v1.3.8) (2026-08-21)

### Bug Fixes

* break glass account auto merge ([#165](https://github.com/hyperi-io/dfe-ui/issues/165)) ([0a08507](https://github.com/hyperi-io/dfe-ui/commit/0a0850765db2629b50245269c29dc397a1ec5e44))
* **ui:** DFE-branded colour logo in the sidebar, right-justified ([#168](https://github.com/hyperi-io/dfe-ui/issues/168)) ([f2b1a52](https://github.com/hyperi-io/dfe-ui/commit/f2b1a52469c36a5b1d37e593f51b61354c5f6189))

## [1.3.7](https://github.com/hyperi-io/dfe-ui/compare/v1.3.6...v1.3.7) (2026-08-20)

### Bug Fixes

* **orgs:** the Organisation IDs field takes tenant IDs, not other orgs ([#152](https://github.com/hyperi-io/dfe-ui/issues/152)) ([9625044](https://github.com/hyperi-io/dfe-ui/commit/9625044fcdac9bb637868626b640270d0ac61330)), closes [dfe-engine#155](https://github.com/hyperi-io/dfe-engine/issues/155)
* **ui:** break-glass reset uses a valid username (405) + skippable step ([#161](https://github.com/hyperi-io/dfe-ui/issues/161)) ([d790d8a](https://github.com/hyperi-io/dfe-ui/commit/d790d8ac6238c3b4e7bb995c6861db059848b013))
* **ui:** drop the stale bundled-dex reference in the proxy comment ([#162](https://github.com/hyperi-io/dfe-ui/issues/162)) ([31e8ad9](https://github.com/hyperi-io/dfe-ui/commit/31e8ad99029779bb6f053798b319ed04974e070d))
* **ui:** label the schemas nav item 'Meta Schemas' ([#163](https://github.com/hyperi-io/dfe-ui/issues/163)) ([eedbf1b](https://github.com/hyperi-io/dfe-ui/commit/eedbf1b26509b09b9710b54a017a8aa3efae744d))

## [1.3.6](https://github.com/hyperi-io/dfe-ui/compare/v1.3.5...v1.3.6) (2026-08-19)

### Bug Fixes

- **ui:** hide unpermitted functions + friendly no-access page ([4d4c6c9](https://github.com/hyperi-io/dfe-ui/commit/4d4c6c915327b6860595633e3b8e6f81b41ace6b))

## [1.3.5](https://github.com/hyperi-io/dfe-ui/compare/v1.3.4...v1.3.5) (2026-08-18)

## [1.3.4](https://github.com/hyperi-io/dfe-ui/compare/v1.3.3...v1.3.4) (2026-08-17)

## [1.3.3](https://github.com/hyperi-io/dfe-ui/compare/v1.3.2...v1.3.3) (2026-08-17)

## [1.3.2](https://github.com/hyperi-io/dfe-ui/compare/v1.3.1...v1.3.2) (2026-08-17)

## [1.3.1](https://github.com/hyperi-io/dfe-ui/compare/v1.3.0...v1.3.1) (2026-08-17)

## [1.3.0](https://github.com/hyperi-io/dfe-ui/compare/v1.2.0...v1.3.0) (2026-08-17)
