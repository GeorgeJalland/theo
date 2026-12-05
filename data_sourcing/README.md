# Quote Extractor

Extract and match quotes from YouTube comments to podcast episode transcripts.

## Usage example

From the repository root, after installing the data-sourcing dependencies and
configuring the required credentials:

```bash
python -m data_sourcing.main --source --process --classify
```

### `--source`

Source episode transcripts from the Spotify API, save them to a folder and create
database records.

### `--process`

Find unprocessed episodes and cross-reference YouTube comments with transcripts to
generate quote records.

### `--classify`

Use a Groq LLM to classify pending quotes as approved if they do not need extra
context.
