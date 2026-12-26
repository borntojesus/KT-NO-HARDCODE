# Ideas worth testing

| Idea | Cheap test |
| --- | --- |
| ~~`--format github`~~ built 2026-12-25 | n/a |
| ~~`--format json`~~ built 2026-12-26 (third pass) | Pipe output through `jq`, count findings per rule on one consumer |
| ~~Per-rule counts and a "disables used" count~~ built 2026-12-26 (eighth pass): text summary, JSON `suppressed`/`suppressedCounts` | Run on one consumer, compare `suppressed` against grep `eslint-disable no-hardcode` |
| Autofix for the safe cases (`#fff` equal to a known token value) | Hand-map 10 literals from one consumer, see how many resolve |
| Baseline file so a legacy project can adopt the lint without fixing everything first | Run on one old consumer, count findings; if > 100 (assumption) a baseline is needed |
| Vue/Svelte script support | Count `.vue`/`.svelte` files across fleet repos; build only if > 0 |
