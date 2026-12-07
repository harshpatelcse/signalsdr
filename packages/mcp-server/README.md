# SignalSDR MCP Server & Agent Skill

Run SignalSDR's free B2B GTM tools (DNS Shield v2, Cold Email Anti-Slop Grader, Signal Radar, Email Permutator) and workspace campaign actions directly inside **Claude Desktop**, **Claude Code**, **Cursor**, or **Antigravity**.

## Setup (`claude_desktop_config.json` / `.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "signalsdr": {
      "command": "python",
      "args": ["-m", "app.mcp_server"],
      "cwd": "./apps/api",
      "env": {
        "SIGNALSDR_API_BASE": "https://signalsdr-api.onrender.com",
        "SIGNALSDR_API_TOKEN": ""
      }
    }
  }
}
```

## Available Tools
- `signalsdr_check_dns` — SPF 10-lookup audit, DKIM, DMARC, BIMI, MTA-STS, TLS-RPT, Spamhaus DBL, copyable fix records
- `signalsdr_grade_email` — Flesch readability, AI-slop phrase scan, spam trigger check, mobile preview
- `signalsdr_signal_radar` — Greenhouse/Ashby/Lever jobs, RDAP age, crt.sh subdomains, GLEIF entity, AEO health
- `signalsdr_permute_email` — Corporate permutations + MX provider + Gravatar/OpenPGP/GitHub existence check
- `signalsdr_list_campaigns` / `signalsdr_list_replies` — Workspace campaigns & intent-tagged replies
