# Ideas worth testing

| Idea | Cheap test |
| --- | --- |
| `--format github` printing `::error file=...` annotations | Run on `fixtures/bad` in a throwaway workflow, check annotations show in the PR |
| `--format json` for dashboards | Pipe output through `jq`, count findings per rule on one consumer |
| Per-rule counts and a "disables used" count to track escape hatches | grep `eslint-disable no-hardcode` across consumers (assumption: few) |
| Autofix for the safe cases (`#fff` equal to a known token value) | Hand-map 10 literals from one consumer, see how many resolve |
| Baseline file so a legacy project can adopt the lint without fixing everything first | Run on one old consumer, count findings; if > 100 (assumption) a baseline is needed |
| Vue/Svelte script support | Count `.vue`/`.svelte` files across fleet repos; build only if > 0 |
