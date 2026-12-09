# RetinaSpot

**RetinaSpot** is an open, reproducible **macOS Retina GUI Grounding Benchmark** and interactive **Failure-Mode Atlas** measuring **Accuracy vs. Latency vs. Cost vs. Local RAM** for cloud and local Apple Silicon Vision-Language Models (VLMs).

- Architecture & roadmap: [SPEC.md](SPEC.md)
- Learning & engineering notes: [notes/00-big-picture.md](notes/00-big-picture.md) | [notes/glossary.md](notes/glossary.md)
- Data contracts: [dataset/schema.json](dataset/schema.json) | [dataset/prediction.schema.json](dataset/prediction.schema.json) | [dataset/atlas-bundle.schema.json](dataset/atlas-bundle.schema.json)

## Quick Check

```bash
uv sync --extra dev && uv run pytest && uv run ruff check .
```

Fixtures (Node 22 + Playwright):

```bash
cd fixtures && npm ci && npm test
npx tsx capture.ts --scene spreadsheet --seed 1..6 --theme both --out out
cd .. && uv run retinaspot package-fixtures && uv run retinaspot overlay build/dataset-dev/samples.jsonl
```

Eval pipeline (mock models, no API keys needed):

```bash
uv run retinaspot eval --model mock:oracle --samples build/dataset-dev/samples.jsonl --out build/results
uv run retinaspot score --predictions build/results/mock_oracle/predictions.jsonl --samples build/dataset-dev/samples.jsonl
uv run retinaspot build-atlas-data --results build/results --samples build/dataset-dev/samples.jsonl --out build/atlas-data
```
