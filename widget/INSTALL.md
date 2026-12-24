# Install the widget with Claude

You need:

- the newest Claude app on an iPhone or iPad with iOS 26.4 or later
- your own Raspberry Pi, set up to answer at `/training.json` through Tailscale (see the README of the repo)
- Tailscale turned on on the iPhone

Steps:

1. Open a new chat in the Claude app and attach `widget.js` and `widget.json`.
2. Send this prompt with the address of your own Pi in the first line:

```text
My Pi address: raspberry.YOUR-TAILNET.ts.net

Make an iPhone Home Screen widget from the two attached files, widget.js and widget.json.
Keep the code, layout and texts exactly as they are. Change only one thing: replace
raspberry.your-tailnet.ts.net with my Pi address in both files. Keep the widget private.
```

3. Follow Claude's steps to add the widget to your Home Screen. Extra large needs iOS 27 and shows the most, small shows only the essentials.

Your address works only inside your tailnet. Do not put your Intervals.icu API key into the chat. The widget does not need it.
