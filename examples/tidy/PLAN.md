# Tidy - plan

Tidy posts the day's tide table to a Telegram channel.

1. A cron job runs `run.sh` daily at 05:00 UTC.
2. `fetch.py` downloads the tide feed from NOAA CO-OPS. If the feed is down, it exits 2 and `run.sh` sends an admin alert; nothing is posted.
3. `format.py` turns the feed into a message.
4. A person approves the message in the `#review` chat before it is posted.
5. `post.py` posts the approved message to the channel.
