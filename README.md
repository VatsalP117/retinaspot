# RetinaSpot

**RetinaSpot** is an open, reproducible **macOS Retina GUI Grounding Benchmark** and interactive **Failure-Mode Atlas** measuring **Accuracy vs. Latency vs. Cost vs. Local RAM** for cloud and local Apple Silicon Vision-Language Models (VLMs).

- Architecture & roadmap: [SPEC.md](SPEC.md)
- Learning & engineering notes: [notes/00-big-picture.md](notes/00-big-picture.md) | [notes/glossary.md](notes/glossary.md)
- Data contracts: [dataset/schema.json](dataset/schema.json) | [dataset/prediction.schema.json](dataset/prediction.schema.json) | [dataset/atlas-bundle.schema.json](dataset/atlas-bundle.schema.json)

## Quick Check (M0)

```bash
uv sync --extra dev && uv run pytest && uv run ruff check .
```
