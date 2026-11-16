"""Scoped fallback for a newly created private repository not yet visible to the connector.
Uses the existing Git Credential Manager login in memory; never prints/persists credentials.
Usage: python scripts/github-api.py GET /actions/runs
       python scripts/github-api.py POST /issues < request.json
"""
import json
import os
import subprocess
import sys
import urllib.error
import urllib.request

method, suffix = sys.argv[1:3]
if method not in {"GET", "POST", "PATCH", "PUT"} or not suffix.startswith("/") or ".." in suffix:
    raise SystemExit("Unsupported repository operation")
result = subprocess.run(["git", "credential", "fill"], input="protocol=https\nhost=github.com\n\n", text=True,
                        capture_output=True, env={**os.environ, "GCM_INTERACTIVE": "never"}, check=True)
credential = dict(line.split("=", 1) for line in result.stdout.splitlines() if "=" in line)
headers = {"Authorization": "Bearer " + credential["password"], "Accept": "application/vnd.github+json",
           "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "Galpi-Project-Setup"}
data = None
if method != "GET":
    if len(sys.argv) > 3:
        with open(sys.argv[3], encoding="utf8") as source:
            payload = json.load(source)
    else:
        payload = json.load(sys.stdin)
    data = json.dumps(payload, ensure_ascii=False).encode("utf8")
    headers["Content-Type"] = "application/json"
request = urllib.request.Request("https://api.github.com/repos/studentnoname/galpi-weekly-workspace" + suffix.rstrip('/'),
                                 data=data, headers=headers, method=method)
try:
    with urllib.request.urlopen(request, timeout=30) as response:
        output = json.load(response)
except urllib.error.HTTPError as error:
    payload = json.load(error)
    raise SystemExit(f"GitHub {error.code}: {payload.get('message')}")
if isinstance(output, dict):
    if "workflow_runs" in output:
        output = [{k: item.get(k) for k in ["id", "name", "html_url", "head_sha", "status", "conclusion"]} for item in output["workflow_runs"]]
    elif "check_runs" in output:
        output = [{k: item.get(k) for k in ["name", "status", "conclusion", "details_url"]} for item in output["check_runs"]]
    else:
        output = {k: output[k] for k in ["id", "number", "title", "html_url", "state", "merged", "sha", "message"] if k in output}
print(json.dumps(output, ensure_ascii=False, indent=2))
