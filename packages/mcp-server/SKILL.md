---
name: signalsdr-gtm
description: Use SignalSDR's free MCP tools to audit domain deliverability, detect zero-key buying signals, grade cold email copy against AI slop, and manage SignalSDR campaigns.
---

# SignalSDR GTM Agent Workflow

1. **Before researching a prospect domain**, call `signalsdr_signal_radar` to gather live ATS hiring signals (Greenhouse/Ashby/Lever), RDAP domain age, crt.sh subdomains, and AEO audit findings with exact citation URLs.
2. **Never hallucinate facts**: only cite claims returned in `evidence_ledger`.
3. **Before drafting or sending**, call `signalsdr_grade_email` and iterate until `qa_score >= 85` with zero AI-slop clichés or unresolved variables.
4. **Before launching from a sender domain**, call `signalsdr_check_dns` to verify SPF lookup count <= 10, DKIM, and DMARC alignment.
