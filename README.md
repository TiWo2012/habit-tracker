# Habit Tracker

This project was generated and iteratively modified with AI assistance.

## Run

1. Start the server:

```bash
python3 server.py
```

2. Open in your browser:

```
http://<your ip>:8000
```

## Backups

Backups are created automatically on every save:

- Daily JSON snapshots in `data/backups/daily/`
- Weekly ZIP archives in `data/backups/weekly/`
- Monthly ZIP archives in `data/backups/monthly/`
- Backups older than 1 year are deleted automatically

### Manual backup command

Run:

```bash
python3 server.py backup
```

This forces a backup run without starting the server.
